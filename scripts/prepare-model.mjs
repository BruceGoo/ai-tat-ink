// Puts the on-device drawing runtime into dist/models/ after `next build`.
// Nothing large lives in the source: each runtime file (about 11 MB together, the WebGPU
// runtime of the open SD 1.5 model) is downloaded from its publisher, checked against the
// sha256 pinned in scripts/model-manifest.json and copied. The 2 GB of weights are fetched by
// the visitor's browser on first use and checked shard by shard there.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, copyFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "scripts/model-manifest.json"), "utf8"));
const cacheDir = process.env.SHIPSITE_MODEL_CACHE || join(root, ".cache", "model-runtime");
const outDir = join(root, "dist", "models");

async function sha256(path) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest("hex");
}

async function fetchFile(file) {
  const target = join(cacheDir, file.path);
  mkdirSync(dirname(target), { recursive: true });
  if (existsSync(target) && statSync(target).size === file.bytes && (await sha256(target)) === file.sha256) return target;
  let last = "";
  for (const base of manifest.bases) {
    try {
      process.stdout.write(`[model] ${file.path} <- ${new URL(base).host}\n`);
      const res = await fetch(`${base}/${file.path}`);
      if (!res.ok) { last = `HTTP ${res.status}`; continue; }
      const tmp = `${target}.part`;
      await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
      if (statSync(tmp).size !== file.bytes || (await sha256(tmp)) !== file.sha256) { last = "size or sha256 mismatch"; continue; }
      renameSync(tmp, target);
      return target;
    } catch (error) { last = String(error?.message || error); }
  }
  throw new Error(`Could not fetch ${file.path}: ${last}`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  for (const file of manifest.files) {
    const dest = join(outDir, file.path);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(await fetchFile(file), dest);
    const part = `${dest}.part`;
    if (existsSync(part)) rmSync(part);
  }
  writeFileSync(join(outDir, "runtime-manifest.json"), JSON.stringify({ version: manifest.version, files: manifest.files.map((f) => ({ path: f.path, sha256: f.sha256 })) }, null, 2));
  process.stdout.write(`[model] runtime ready in dist/models (${manifest.files.length} files)\n`);
}

main().catch((error) => { console.error(error); process.exit(1); });
