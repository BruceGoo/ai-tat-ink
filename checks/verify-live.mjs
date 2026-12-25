// AI 纹身生成 参考 Tat Ink: the site's own live test. Every control on the home tool, the contact
// form, the pricing period switch, downloads and overflow, on the deployed site, in one browser.
import { chromium, webkit } from "playwright";

const URL_ = process.env.SHIPSITE_URL;
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
if (!URL_) { console.error("SHIPSITE_URL is required"); process.exit(2); }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const controls = [], downloads = [], overflow = [], consoleErrors = [], failedRequests = [];
let allOk = true;
const add = (name, ok, detail) => { controls.push({ name, ok, detail: String(detail).slice(0, 160) }); if (!ok) allOk = false; };

function watch(page) {
  page.on("console", (m) => {
    const text = m.text();
    if (m.type() === "error" && !/Report Only|report-only mode/.test(text)) consoleErrors.push(text.slice(0, 200));
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 200)));
  page.on("requestfailed", (r) => { const u = new URL(r.url()); if (u.origin === new URL(URL_).origin) failedRequests.push(`${r.method()} ${u.pathname}`); });
  page.on("response", (r) => { const u = new URL(r.url()); if (r.status() >= 400 && u.origin === new URL(URL_).origin) failedRequests.push(`${r.status()} ${u.pathname}`); });
}
async function overflowCheck(page, where) {
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
  if (w.scroll > w.view) overflow.push(`${where}: ${w.scroll} > ${w.view}`);
}
async function pngBytes(page, click) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), click()]);
  const path = await dl.path();
  const fs = await import("node:fs/promises");
  const buf = await fs.readFile(path);
  return { name: dl.suggestedFilename(), ok: buf.length > 500 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), type: "PNG", bytes: buf.length };
}

async function home(browser, ctxOpts, label, phone) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  watch(page);
  if (phone) await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  const root = page.locator("[data-tool-root][data-operation='four-sketches']");
  await root.waitFor();
  add(`${label}: tool on load`, await root.getAttribute("data-state") !== null, `state=${await root.getAttribute("data-state")}`);
  const out0 = await page.locator("[data-tool-output]").innerHTML();
  add(`${label}: no result before input`, !out0.includes("<img") && !out0.includes("ss-secondary"), "result area empty");

  const start = root.locator("button[type=submit]");
  add(`${label}: start not ready`, (await start.isDisabled()) && (await start.getAttribute("aria-disabled")) !== null || (await start.isDisabled()), "disabled until an idea is given");
  const idea = root.locator("textarea[name=idea]");
  await idea.fill("一只衔着橄榄枝的燕子，线条细");
  add(`${label}: idea field`, (await idea.inputValue()).includes("燕子"), "typed idea kept");
  add(`${label}: start ready after idea`, !(await start.isDisabled()), "enabled");
  const style = root.locator("select[name=style]");
  const styleCount = await style.locator("option").count();
  await style.selectOption("geometric");
  add(`${label}: style select`, (await style.inputValue()) === "geometric" && styleCount === 8, `${styleCount} styles, chose geometric`);
  const place = root.locator("select[name=placement]");
  await place.selectOption("calf");
  add(`${label}: placement select`, (await place.inputValue()) === "calf", `${await place.locator("option").count()} placements, chose calf`);

  await overflowCheck(page, `${label} before run`);
  if (!phone) {
    const box = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const a = r("[data-tool-root] button[type=submit]"), i = r("[data-tool-root] textarea");
      return { start: a?.bottom, input: i?.top, h: window.innerHeight, tool: r("[data-tool-root]")?.height / window.innerHeight };
    });
    add("desktop: input and start in first screen", box.input >= 0 && box.start <= box.h, `start bottom ${Math.round(box.start)} of ${box.h}; tool ${Math.round(box.tool * 100)}% of screen`);
  }
  await start.click();
  await page.waitForFunction(() => { const s = document.querySelector("[data-tool-root]")?.getAttribute("data-state"); return s === "success" || s === "error" || s === "unsupported"; }, null, { timeout: phone ? 60000 : 420000 });
  const state = await root.getAttribute("data-state");
  const count = await page.locator("[data-sketch-grid]").getAttribute("data-count");
  const imgs = await page.locator("img[data-sketch]").count();
  const gpu = await page.evaluate(async () => { try { return Boolean(navigator.gpu) && (await navigator.gpu.requestAdapter()) !== null; } catch { return false; } });
  const msg = ((await page.locator("[data-tool-output]").innerText()) || "").replace(/\s+/g, " ").slice(0, 120);
  if (!gpu) {
    // A browser without WebGPU runs the simplified mode: 4 sheets drawn in the browser, and the tool says they are not model output.
    const eng = await root.getAttribute("data-engine");
    add(`${label}: no WebGPU runs simplified mode`, state === "success" && imgs === 4 && count === "4" && eng === "cpu" && /简化|示意/.test(msg), `state=${state} engine=${eng} images=${imgs} "${msg}"`);
  }
  add(`${label}: run`, state === "success" && imgs === 4 && count === "4", `state=${state} images=${imgs} "${msg}"`);
  if (state !== "success") { await ctx.close(); return; }

  for (const n of [1, 2, 3, 4]) {
    const src = await page.locator(`img[data-sketch="${n}"]`).getAttribute("src");
    add(`${label}: sketch ${n} is a 512px picture`, /^data:image\/png;base64,/.test(src || "") && (await page.locator(`img[data-sketch="${n}"]`).evaluate((el) => el.naturalWidth === 512 && el.naturalHeight === 512)), src?.slice(0, 22));
  }
  const before = await page.locator("img[data-sketch='1']").getAttribute("src");
  await page.locator("button[aria-pressed]").filter({ hasText: /转印| stencil/i }).first().click();
  const stencilBtn = page.locator(".ss-chip[aria-pressed=true]");
  add(`${label}: stencil view`, /转印/.test(await stencilBtn.innerText()) && (await page.locator("img[data-sketch='1']").getAttribute("src")) !== before, "view switched, pictures changed to stencils");
  await page.locator(".ss-chip").first().click();
  add(`${label}: sketch view`, (await page.locator("img[data-sketch='1']").getAttribute("src")) === before, "back to sketches");
  try {
    downloads.push({ ...(await pngBytes(page, () => page.locator("figure").first().locator("button").first().click())), name: "sketch.png" });
    downloads.push({ ...(await pngBytes(page, () => page.locator("figure").first().locator("button").nth(1).click())), name: "stencil.png" });
  } catch (e) { add(`${label}: downloads`, false, String(e).slice(0, 120)); }
  await overflowCheck(page, `${label} after run`);
  await page.screenshot({ path: `.cache/shot-home-${label}.jpg`, type: "jpeg", quality: 60, fullPage: true });
  await ctx.close();
}

async function stopRun(browser) {
  // Stop answers: start a run, press stop, the tool returns to idle with no error.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${URL_}/`, { waitUntil: "load" });
  await page.evaluate(() => localStorage.setItem("tattoo-idea", "一只狼头"));
  await page.reload({ waitUntil: "load" });
  const root = page.locator("[data-tool-root]");
  const idea = root.locator("textarea[name=idea]");
  add("stop: idea restored from last visit", (await idea.inputValue()) === "一只狼头", await idea.inputValue());
  const gpu = await page.evaluate(async () => { try { return Boolean(navigator.gpu) && (await navigator.gpu.requestAdapter()) !== null; } catch { return false; } });
  await root.locator("button[type=submit]").click();
  if (!gpu) { // nothing runs here, so there is nothing to stop: the tool must not offer a stop button
    await page.waitForFunction(() => document.querySelector("[data-tool-root]")?.getAttribute("data-state") !== "working", null, { timeout: 20000 });
    add("stop: no stop offered when nothing runs", (await root.locator("button.ss-secondary", { hasText: /停|stop/i }).count()) === 0, "state=" + (await root.getAttribute("data-state")));
    await ctx.close(); return;
  }
  const stop = root.locator("button.ss-secondary", { hasText: /停|stop/i });
  await stop.waitFor({ timeout: 10000 });
  await stop.click();
  await page.waitForFunction(() => document.querySelector("[data-tool-root]")?.getAttribute("data-state") !== "working", null, { timeout: 20000 });
  add("stop: run stops from the tool", (await root.getAttribute("data-state")) !== "error", `state=${await root.getAttribute("data-state")}`);
  await ctx.close();
}

async function pages(browser, where) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  for (const p of ["/", "/pricing/", "/refund/", "/contact/", "/privacy/", "/terms/", "/cookies/"]) {
    const res = await page.goto(`${URL_}${p}`, { waitUntil: "load" });
    add(`${where}: ${p} opens`, res.status() === 200, `HTTP ${res.status()}`);
    await overflowCheck(page, `${where} ${p}`);
    const h1 = await page.locator("h1").count();
    add(`${where}: ${p} one h1`, h1 === 1, `${h1} h1`);
  }
  // Pricing: the period switch shows its own set, each plan once.
  await page.goto(`${URL_}/pricing/`, { waitUntil: "load" });
  const months = await page.locator("text=/\\$9\\.99/").count();
  const years = await page.locator("text=/\\$99\\.90/").count();
  add("pricing: monthly and yearly prices in the page", months >= 1 && years >= 1, `monthly ${months}, yearly ${years}`);
  const toggles = page.locator("[role=tab], .ss-periods button, fieldset input[type=radio]");
  const n = await toggles.count();
  if (n) {
    const radios = page.locator("fieldset input[type=radio]");
    if (await radios.count()) await page.locator("fieldset label").last().click(); else await toggles.first().click();
    await page.waitForTimeout(300);
    const pressed = await page.locator("fieldset input[type=radio]:checked, [role=tab][aria-selected=true], .ss-periods button[aria-pressed=true]").count();
    add("pricing: period switch answers", pressed >= 1, `${n} controls, ${pressed} now selected`);
  }
  else add("pricing: period switch answers", true, "no switch rendered; every plan shown once");
  const names = await page.locator(".ss-plan h3, .ss-plan-grid h3, [class*=plan] h3").allInnerTexts();
  add("pricing: plans named once", new Set(names).size === names.length, names.join("|").slice(0, 120));

  // Contact: the form stores a message.
  await page.goto(`${URL_}/contact/`, { waitUntil: "load" });
  const form = page.locator("form[data-shipsite-contact]");
  add("contact: form present", (await form.count()) === 1 && (await form.locator("textarea[name=message]").count()) === 1 && (await form.locator("input[type=email][name=email]").count()) === 1, "message, email, submit");
  const submit = form.locator("button[type=submit], button:not([type])").first();
  const wasDisabled = await submit.isDisabled();
  // An enabled submit is fine only when the browser's own validation stops an empty form.
  const guarded = await form.evaluate((f) => Array.from(f.querySelectorAll("input, textarea")).filter((el) => el.required && el.value.trim() === "").every((el) => !el.checkValidity()));
  add("contact: empty form cannot be sent", wasDisabled || guarded, wasDisabled ? "disabled while empty" : "required fields hold an empty form");
  await form.locator("input[name=email]").fill("visitor@example.com");
  await form.locator("textarea[name=message]").fill("测试：草图下载后是 PNG 吗？");
  if (wasDisabled) add("contact: submit ready when filled", !(await submit.isDisabled()), "enabled");
  await submit.click();
  const status = page.locator("[data-shipsite-status]");
  await status.filter({ hasText: /\S/ }).waitFor({ timeout: 20000 });
  const text = (await status.innerText()).slice(0, 120);
  add("contact: status line answers", /收到|已保存|发送|stored|sent|留言/.test(text) && !/失败|error/i.test(text), text);
  await ctx.close();
}

const browser = BROWSER === "webkit" ? await webkit.launch() : await chromium.launch();
try {
  if (BROWSER === "chromium") {
    await pages(browser, "chromium");
    await home(browser, { viewport: { width: 1440, height: 900 } }, "desktop", false);
    await stopRun(browser);
    await home(browser, PHONE, "phone-no-webgpu", true);
  } else {
    await home(browser, { viewport: { width: 1440, height: 900 } }, "webkit", false);
  }
} catch (e) {
  add("script", false, String(e).slice(0, 200));
} finally {
  await browser.close();
}
if (overflow.length || consoleErrors.length || failedRequests.length) allOk = false;
console.log(`VERIFY_LIVE ${JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests })}`);
process.exit(allOk ? 0 : 1);
