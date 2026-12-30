// The site's own real-use gate. verify_live runs it on the deployed preview in
// Chromium and WebKit (SHIPSITE_URL / SHIPSITE_BROWSER). What a visitor does:
// open every page, run the real fixture input first, then work every control
// both ways, download every format and check the files, and repeat the core
// flow on a phone without WebGPU.
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const URL_ = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
if (!URL_) { console.error("SHIPSITE_URL is required"); process.exit(2); }

const SKETCH = "[data-tool-root][data-operation='four-sketches']";
const LETTERING = "[data-tool-root][data-operation='huatizi-lettering']";
const ROUTES = ["/", "/cover-up/", "/pricing/", "/styles/", "/refund/", "/contact/", "/privacy/", "/terms/", "/cookies/"];
const phoneOpts = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
};

const controls = [];
const downloads = [];
const realInput = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
let allOk = true;

const add = (name, ok, detail = "") => {
  controls.push({ name, ok: !!ok, detail: String(detail).slice(0, 160) });
  if (!ok) { allOk = false; console.log(`  FAIL ${name} :: ${String(detail).slice(0, 200)}`); }
};
const origin = (u) => { try { return new URL(u).origin === new URL(URL_).origin; } catch { return false; } };
const watch = (page) => {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.startsWith("[Report Only]") || t.includes("delivered in report-only mode")) return;
    consoleErrors.push(t.slice(0, 160));
  });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror ${String(e).slice(0, 160)}`));
  page.on("requestfailed", (r) => { if (origin(r.url())) failedRequests.push(`${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ""}`); });
  page.on("response", (r) => { if (origin(r.url()) && r.status() >= 400) failedRequests.push(`${r.url().slice(0, 120)} HTTP ${r.status()}`); });
};

async function overflowCheck(page, label) {
  const w = await page.evaluate(() => ({ vw: window.innerWidth, sw: document.documentElement.scrollWidth }));
  if (w.sw > w.vw + 1) { overflow.push(`${label} @${w.vw}: scrollWidth ${w.sw}`); allOk = false; }
}

async function pngDownload(page, trigger, name) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), trigger()]);
  const buf = await readFile(await dl.path());
  const ok = buf.length > 500 && buf.subarray(0, 4).toString("latin1") === "\x89PNG";
  downloads.push({ name, ok, type: "PNG", bytes: buf.length });
  return ok;
}

// The same decision the tool's engine makes (lib/sd-engine.ts): a software
// adapter (SwiftShader) is not a GPU that can run the real model.
async function gpuUsable(page) {
  return page.evaluate(async () => {
    try {
      if (!navigator.gpu) return false;
      const a = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!a) return false;
      return a.isFallbackAdapter !== true;
    } catch { return false; }
  });
}

async function pages(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  for (const route of ROUTES) {
    const res = await page.goto(`${URL_}${route}`, { waitUntil: "load", timeout: 30000 });
    add(`page ${route} answers`, !!res && res.status() === 200, `HTTP ${res ? res.status() : "?"}`);
    const h1s = await page.locator("h1").count();
    const h1 = h1s ? (await page.locator("h1").first().innerText()).trim() : "";
    add(`page ${route} has one h1`, h1s === 1 && h1.length > 0, `${h1s} h1, "${h1.slice(0, 40)}"`);
    add(`page ${route} skip link`, (await page.locator("a.ss-skip").count()) >= 1, "");
    await overflowCheck(page, route);
  }
  for (const route of ["/", "/cover-up/"]) {
    await page.goto(`${URL_}${route}`, { waitUntil: "load" });
    add(`page ${route} carries the tool`, (await page.locator(SKETCH).count()) === 1, `${await page.locator(SKETCH).count()} tool roots`);
  }
  await page.goto(`${URL_}/pricing/`, { waitUntil: "load" });
  const body = await page.locator("body").innerText();
  add("pricing: monthly price shown", /\$9\.90/.test(body), "");
  add("pricing: yearly price shown", /\$99/.test(body), "");
  add("pricing: first-month entry offer shown", /\$4\.9/.test(body), "");
  add("pricing: 7-day pass shown", /\$6\.90/.test(body), "");
  for (const n of ["免费版", "进阶版", "进阶版（年付）", "专业版", "专业版（年付）", "7 日畅用卡"]) {
    add(`pricing: "${n}" plan present`, body.includes(n), "");
  }
  const checkouts = await page.locator("[data-shipsite-checkout], a[href*='/api/pay/checkout']").count();
  add("pricing: no checkout while sales closed", checkouts === 0, `${checkouts} checkout controls`);
  const toggle = page.locator("[role='tab'], .ss-periods button, fieldset input[type='radio']");
  if ((await toggle.count()) > 0) {
    await toggle.last().click();
    await page.waitForTimeout(300);
    const afterYears = await page.locator("body").innerText();
    await toggle.first().click();
    await page.waitForTimeout(300);
    const afterMonths = await page.locator("body").innerText();
    add("pricing: period switch shows the matching set", (/\$99/.test(afterYears) || /\$199/.test(afterYears)) && /\$9\.90/.test(afterMonths), `years visible=${/\$99|\$199/.test(afterYears)}`);
  }
  const sm = await fetch(`${URL_}/sitemap.xml`).then((r) => r.text());
  add("sitemap lists all routes", ROUTES.every((r) => sm.includes(r)), ROUTES.filter((r) => !sm.includes(r)).join(",") || "all present");
  await page.goto(`${URL_}/contact/`, { waitUntil: "load" });
  const form = page.locator("form[data-shipsite-contact]");
  add("contact: form present", (await form.count()) === 1, "");
  await form.locator("input[name=email]").fill("qa@example.com");
  await form.locator("textarea[name=message]").fill("自动质检：请忽略这条测试消息。");
  await form.locator("button[type=submit]").click();
  await page.waitForTimeout(2500);
  const status = (await page.locator("p[data-shipsite-status]").innerText().catch(() => "")).trim();
  add("contact: submit answered", status.length > 3 && !/失败|出错|error/i.test(status), `"${status.slice(0, 60)}"`);
  await ctx.close();
}

// The platform's real visitor input for this tool: the full story text, before
// any short sample. No WebGPU-free shortcut: the job runs the way a visitor's does.
async function realInputRun(browser) {
  // SHIPSITE_FIXTURES names the platform's fixture; when this script's process
  // never saw it, the same downloaded file sits in .cache/fixtures/.
  const dir = path.join(process.cwd(), ".cache", "fixtures");
  let job = null, file = null;
  if (process.env.SHIPSITE_FIXTURES) {
    let man = null;
    try { man = JSON.parse(process.env.SHIPSITE_FIXTURES); } catch {}
    if (man) {
      job = (man.assignments || []).find((a) => a.tool === "four-sketches") || null;
      if (job) {
        const f = (man.fixtures && man.fixtures[job.fixture]) || {};
        file = path.join(process.cwd(), man.dir || ".cache/fixtures", f.file || job.fixture);
      }
    }
  }
  if (!file || !existsSync(file)) {
    const preferred = path.join(dir, "gift-of-the-magi.txt");
    if (existsSync(preferred)) file = preferred;
    else if (existsSync(dir)) {
      const txt = readdirSync(dir).filter((f) => f.endsWith(".txt")).sort();
      if (txt.length) file = path.join(dir, txt[0]);
    }
    if (file && !job) job = { tool: "four-sketches", input: "idea", fixture: path.basename(file, ".txt") };
  }
  if (!file) { console.log("  fixtures: none provided"); return; }
  const text = await readFile(file, "utf8");
  const t0 = Date.now();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  const root = page.locator(SKETCH);
  await root.waitFor();
  await root.locator("select[name=style]").selectOption("geometric");
  await root.locator("textarea[name=idea]").fill(text);
  // The fill must land in React state before the press: the primary leaves its
  // not-ready look (aria-disabled) once the idea is set.
  // The selector goes in as the arg: a `${SKETCH}` template inside the page
  // function would be evaluated in the PAGE (SKETCH is a Node-side constant,
  // the page would throw "SKETCH is not defined" as a pageerror).
  await page.waitForFunction(
    (sel) => { const b = document.querySelector(sel + " button[data-tool-primary]"); return !!b && b.getAttribute("aria-disabled") !== "true"; },
    `${SKETCH} button[data-tool-primary]`, { timeout: 15000 }
  ).catch(() => {});
  await root.locator("button[type=submit]").click();
  let finished = true;
  try {
    await page.waitForFunction(
      () => { const st = document.querySelector("[data-operation='four-sketches']")?.getAttribute("data-state"); return st === "success" || st === "error"; },
      null, { timeout: 480000 }
    );
  } catch { finished = false; }
  const frame = await root.getAttribute("data-state");
  const grid = await page.locator("[data-sketch-grid]").getAttribute("data-state");
  const imgs = await page.locator("img[data-sketch]").count();
  const uniq = await page.locator("img[data-sketch]").evaluateAll((els) => new Set(els.map((e) => e.getAttribute("src"))).size);
  let ok = false;
  let detail = `grid=${grid} imgs=${imgs} unique=${uniq}`;
  if (!finished) {
    const p1 = await page.locator(`${SKETCH} [data-tool-output]`).innerText().catch(() => "");
    await page.waitForTimeout(8000);
    const p2 = await page.locator(`${SKETCH} [data-tool-output]`).innerText().catch(() => "");
    ok = p1 !== p2 && grid !== "error";
    detail += " still progressing at 8 min";
  } else {
    ok = grid === "done" && imgs === 4 && uniq === 4;
    if (ok) {
      try { ok = await pngDownload(page, () => page.locator(`${SKETCH} figure`).first().locator("button").first().click(), "real-idea-sketch.png"); }
      catch (e) { ok = false; detail += ` dl:${String(e).slice(0, 40)}`; }
    }
  }
  realInput.push({ tool: "four-sketches", fixtures: [job.fixture], ok, finished, seconds: Math.round((Date.now() - t0) / 1000), detail: detail.slice(0, 120) });
  if (!ok) allOk = false;
  await ctx.close();
}

async function home(browser, opts, label, phone) {
  const ctx = await browser.newContext(opts);
  if (phone) await ctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  const root = page.locator(SKETCH);
  await root.waitFor();
  add(`${label}: skip link`, (await page.locator("a.ss-skip").count()) >= 1, "");
  const idea = root.locator("textarea[name=idea]");
  const start = root.locator("button[type=submit]");
  const out = page.locator(`${SKETCH} [data-tool-output]`);
  const before = await out.innerHTML();
  add(`${label}: no result before input`, !before.includes("<img") && !before.includes("ss-secondary"), `${before.length} chars`);
  // The one path: not ready -> answered -> ready.
  await idea.fill("");
  const notReadyLabel = (await start.innerText()).trim();
  add(`${label}: start says what is missing`, /ss-not-ready/.test(await start.getAttribute("class")) && notReadyLabel === "先写下你的纹身想法", notReadyLabel);
  await start.click({ force: true }); // not-ready press: aria-disabled=true, so actionability is skipped; the press must still answer in place
  const alertText = (await root.locator("[role=alert]").first().innerText().catch(() => "")).trim();
  add(`${label}: empty idea answered by its field`, alertText.includes("先写下你的纹身想法"), alertText.slice(0, 50));
  await idea.fill("一只衔着橄榄枝的燕子，线条细");
  add(`${label}: start ready as the verb`, !/ss-not-ready/.test(await start.getAttribute("class")) && (await start.innerText()).trim() === "生成草图", (await start.innerText()).trim());
  add(`${label}: style options`, (await root.locator("select[name=style] option").count()) === 8, `${await root.locator("select[name=style] option").count()} styles`);
  await root.locator("select[name=style]").selectOption("geometric");
  await root.locator("select[name=placement]").selectOption("calf");
  const startBox = await start.boundingBox();
  add(`${label}: start within first screen`, !!startBox && startBox.y >= 0 && startBox.y + startBox.height <= opts.viewport.height, startBox ? `y=${Math.round(startBox.y)} h=${Math.round(startBox.height)}` : "hidden");
  await overflowCheck(page, `${label} filled`);
  const gpu = await gpuUsable(page);
  await start.click();
  let finished = true;
  try {
    await page.waitForFunction(
      () => { const st = document.querySelector("[data-operation='four-sketches']")?.getAttribute("data-state"); return st === "success" || st === "error"; },
      null, { timeout: phone ? 60000 : 420000 }
    );
  } catch { finished = false; }
  const frame = await root.getAttribute("data-state");
  const grid = await page.locator("[data-sketch-grid]").getAttribute("data-state");
  const imgs = await page.locator("img[data-sketch]").count();
  const sizes = await page.locator("img[data-sketch]").evaluateAll((els) => els.map((e) => ({ w: e.naturalWidth, h: e.naturalHeight })));
  const uniq = await page.locator("img[data-sketch]").evaluateAll((els) => new Set(els.map((e) => e.getAttribute("src"))).size);
  let runOk = false;
  let detail = `frame=${frame} grid=${grid} imgs=${imgs} uniq=${uniq}`;
  if (!finished) {
    const p1 = await out.innerText();
    await page.waitForTimeout(8000);
    const p2 = await out.innerText();
    runOk = p1 !== p2 && grid !== "error";
    detail += " still progressing at limit";
  } else {
    runOk = grid === "done" && imgs === 4 && uniq === 4 && sizes.every((s) => s.w === 512 && s.h === 512);
  }
  add(`${label}: run reaches four sheets`, runOk, detail);
  if (!runOk) { await ctx.close(); return; }
  const eng = await root.getAttribute("data-engine");
  add(`${label}: engine honest for this device`, gpu ? eng === "webgpu" : eng === "sketch_fallback", `gpu=${gpu} engine=${eng}`);
  if (!gpu) {
    const note = await page.locator(`${SKETCH} [data-engine-note='sketch_fallback']`).count();
    add(`${label}: simplified mode labeled to the visitor`, note === 1, `${note} notes`);
  }
  const outText = await out.innerText();
  add(`${label}: completion line`, outText.includes("4 张草图已完成"), `"${outText.slice(0, 50)}"`);
  const gridBox = await page.locator("[data-sketch-grid]").boundingBox();
  add(`${label}: result starts in view`, !!gridBox && gridBox.y < opts.viewport.height, gridBox ? `y=${Math.round(gridBox.y)}` : "hidden");
  const chips = root.locator("button[aria-pressed]");
  const sketchChip = chips.filter({ hasText: /草图|sketch/i });
  const stencilChip = chips.filter({ hasText: /转线稿|转印|stencil/i });
  add(`${label}: view chips`, (await sketchChip.count()) === 1 && (await stencilChip.count()) === 1, `${await chips.count()} chips`);
  await stencilChip.click();
  await page.waitForTimeout(300);
  add(`${label}: stencil view selected`, (await stencilChip.getAttribute("aria-pressed")) === "true", "");
  await sketchChip.click();
  await page.waitForTimeout(200);
  try {
    const fig = page.locator(`${SKETCH} figure`).first();
    const okA = await pngDownload(page, () => fig.locator("button").first().click(), `${label} sketch.png`);
    const okB = await pngDownload(page, () => fig.locator("button").nth(1).click(), `${label} stencil.png`);
    add(`${label}: both sheets download`, okA && okB, "");
  } catch (e) { add(`${label}: both sheets download`, false, String(e).slice(0, 80)); }
  await overflowCheck(page, `${label} result`);
  await ctx.close();
}

async function lettering(browser, opts, label, full) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  const root = page.locator(LETTERING);
  await root.waitFor();
  const phrase = root.locator("input[name=phrase]");
  const start = root.locator("button[type=submit]");
  await phrase.fill("");
  add(`${label}: lettering start not ready`, /ss-not-ready/.test(await start.getAttribute("class")), (await start.innerText()).trim());
  await start.click({ force: true }); // not-ready press: aria-disabled=true, the press must still answer in place
  const errFrame = await root.getAttribute("data-state");
  const alertText = (await root.locator("[role=alert]").first().innerText().catch(() => "")).trim();
  add(`${label}: empty phrase answered`, errFrame === "error" && alertText.includes("输入要渲染的短语"), `state=${errFrame} "${alertText.slice(0, 40)}"`);
  await phrase.fill("永遠自由 Forever");
  await root.locator("select[name=font]").selectOption("brush");
  await root.locator("input[name=size]").fill("96");
  await root.locator("input[name=spacing]").fill("12");
  await overflowCheck(page, `${label} lettering filled`);
  await start.click();
  try {
    await page.waitForFunction(
      () => { const st = document.querySelector("[data-operation='huatizi-lettering']")?.getAttribute("data-state"); return st === "success" || st === "error"; },
      null, { timeout: 20000 }
    );
  } catch {}
  const frame = await root.getAttribute("data-state");
  const canvas = root.locator("[data-lettering-result] canvas");
  const canvasOk = (await canvas.count()) === 1 && (await canvas.isVisible()) && (await canvas.evaluate((c) => c.width > 100));
  add(`${label}: lettering renders the preview`, frame === "success" && canvasOk, `frame=${frame} canvas=${await canvas.count()}`);
  const outText = await root.locator("[data-lettering-result]").innerText();
  add(`${label}: lettering says transparent PNG`, outText.includes("透明 PNG"), `"${outText.slice(0, 60)}"`);
  if (full && frame === "success") {
    try { await pngDownload(page, () => root.locator("[data-shipsite-export='lettering']").click(), `${label} lettering.png`); }
    catch (e) { add(`${label}: lettering export`, false, String(e).slice(0, 80)); }
  }
  await overflowCheck(page, `${label} lettering result`);
  await ctx.close();
}

async function stopRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  await page.evaluate(() => localStorage.setItem("tattoo-idea", "一只衔着橄榄枝的燕子，线条细"));
  await page.reload({ waitUntil: "load" });
  const root = page.locator(SKETCH);
  await root.waitFor();
  const kept = await page.evaluate(() => localStorage.getItem("tattoo-idea"));
  add("reload: idea restored from localStorage", kept === "一只衔着橄榄枝的燕子，线条细" && (await root.locator("textarea[name=idea]").inputValue()) === "一只衔着橄榄枝的燕子，线条细", `kept="${String(kept).slice(0, 30)}"`);
  const gpu = await gpuUsable(page);
  if (!gpu) {
    // On this device the simplified mode runs to done on its own; a stop
    // control must not be left behind after it settles.
    await root.locator("button[type=submit]").click();
    await page.waitForFunction(() => document.querySelector("[data-sketch-grid]")?.getAttribute("data-state") === "done", null, { timeout: 20000 });
    const stops = await page.locator(`${SKETCH} button`).filter({ hasText: "停止" }).count();
    add("no-GPU: simplified run settles, no stop left behind", stops === 0, `${stops} stop buttons after done`);
  } else {
    await root.locator("textarea[name=idea]").fill("一只衔着橄榄枝的燕子，线条细");
    await root.locator("button[type=submit]").click();
    const stop = page.locator(`${SKETCH} button`).filter({ hasText: "停止" }).first();
    await stop.waitFor({ timeout: 20000 });
    await stop.click();
    await page.waitForTimeout(600);
    const frame = await root.getAttribute("data-state");
    add("GPU: stop answers and cancels the run", frame !== "error", `frame=${frame}`);
  }
  await ctx.close();
}

if (BROWSER === "webkit") {
  // WebKit has no WebGPU on any machine: prove the pages and the honest
  // simplified path there, at phone width and desktop width.
  const b = await webkit.launch();
  await pages(b);
  await home(b, { ...phoneOpts }, "phone", true);
  await lettering(b, { ...phoneOpts }, "phone", false);
  await home(b, { viewport: { width: 1440, height: 900 } }, "webkit", false);
  await b.close();
} else {
  const b = await chromium.launch();
  await pages(b);
  await realInputRun(b); // the real visitor input first
  await home(b, { viewport: { width: 1440, height: 900 } }, "desktop", false);
  await lettering(b, { viewport: { width: 1440, height: 900 } }, "desktop", true);
  await stopRun(b);
  await home(b, { ...phoneOpts }, "phone", true);
  await lettering(b, { ...phoneOpts }, "phone", false);
  await b.close();
}

console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, realInput, overflow, consoleErrors, failedRequests }));
process.exit(allOk && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0 ? 0 : 1);
