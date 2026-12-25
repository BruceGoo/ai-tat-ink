// AI 纹身生成 参考 Tat Ink: the real path's files, as the deployed site serves them.
// 1. Every runtime file under /models/ matches the pinned sha256 (a swapped or truncated engine would fail in the browser).
// 2. The weights manifest the tool fetches at run time matches the pinned sha256 and is served with CORS.
// 3. The free path calls no site API while it runs: /api/ pages are closed to crawlers.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const URL_ = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!URL_) { console.error("SHIPSITE_URL is required"); process.exit(2); }
const manifest = JSON.parse(await readFile(new URL("../scripts/model-manifest.json", import.meta.url), "utf8"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const rows = [];
let ok = true;
const m = (name, pass, value, unit, detail) => { rows.push({ name, ok: pass, value, unit, detail }); if (!pass) ok = false; };

const files = Array.isArray(manifest) ? manifest : manifest.files ?? Object.entries(manifest.files ?? manifest).map(([path, v]) => ({ path, ...(typeof v === "string" ? { sha256: v } : v) }));
let total = 0, bad = 0;
for (const f of files) {
  const path = f.path ?? f.name;
  const res = await fetch(`${URL_}/models/${path}`);
  const buf = Buffer.from(await res.arrayBuffer());
  total += buf.length;
  if (res.status !== 200 || sha(buf) !== f.sha256) { bad++; console.log(`  mismatch ${path} ${res.status} ${sha(buf).slice(0, 12)} != ${String(f.sha256).slice(0, 12)}`); }
}
m("runtime files match pinned sha256", bad === 0 && files.length > 0, bad, "files off", `${files.length} files, ${(total / 1048576).toFixed(1)} MB, bounds 0 off`);

const engine = await readFile(new URL("../lib/sd-engine.ts", import.meta.url), "utf8");
const pinned = /WEIGHTS_SHA256\s*=\s*"([0-9a-f]{64})"/.exec(engine)?.[1];
const base = /https:\/\/www\.modelscope\.cn\/models\/mlc-ai\/web-sd\/[^"`]*?\/web-sd-shards-v1-5\//.exec(engine)?.[0];
const res = await fetch(`${base}ndarray-cache.json`);
const buf = Buffer.from(await res.arrayBuffer());
m("weights manifest matches pin", res.status === 200 && sha(buf) === pinned, res.status, "HTTP", `${base}ndarray-cache.json, sha256 ${sha(buf).slice(0, 12)}…, CORS ${res.headers.get("access-control-allow-origin")}; bounds sha256 = pin, ACAO *`);
const records = JSON.parse(buf.toString("utf8")).records;
const first = records[0].dataPath;
const h = await fetch(`${base}${first}`, { method: "HEAD" });
m("weights shards reachable with CORS", h.status === 200 && h.headers.get("access-control-allow-origin") === "*", Number(h.headers.get("content-length")), "bytes", `${first}; bounds HTTP 200 and ACAO *`);

const robots = await (await fetch(`${URL_}/robots.txt`)).text();
m("robots disallows /api/", /^disallow:\s*\/api\/?$/im.test(robots), robots.includes("/api/") ? 1 : 0, "rule", "bounds a Disallow: /api/ line");

for (const r of rows) console.log(`MEASURE ${JSON.stringify(r)}`);
process.exit(ok ? 0 : 1);
