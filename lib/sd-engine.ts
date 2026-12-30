// The on-device drawing engine: MLC's Web Stable Diffusion (open SD 1.5 weights, bf16) running
// on WebGPU through Apache TVM's WebGPU runtime. Nothing a visitor writes leaves the device.
// The runtime libraries (~11 MB) are self-hosted under /models/; the weights (~2.06 GB, 31
// shards) are fetched once from the model's own public repository, every shard checked against
// the sha256 the model's cache manifest carries, and kept in the browser's Cache Storage.

export type Device = "webgpu";

export type Progress = {
  stage: "runtime" | "weights" | "compile" | "run";
  label: string;
  /** 0..100, null when the stage cannot be measured. */
  percent: number | null;
  bytes?: number;
  totalBytes?: number;
};

export type EngineError =
  | "runtime_load_failed"
  | "weights_failed"
  | "no_adapter"
  | "run_failed"
  | "aborted";

const BASE = "/models/";
const WEIGHTS_URL = "https://www.modelscope.cn/models/mlc-ai/web-sd/resolve/master/web-sd-shards-v1-5/ndarray-cache.json";
const WEIGHTS_SHA256 = "d1342c49efdffbc8569012fb0b71c8977dc45fc5052b44cb624bcb0b23ecf464";

type Runtime = { tvm: any; EmccWASI: any; SDPipeline: any; Tokenizer: any };



let runtime: Promise<Runtime> | null = null;
let instance: SdEngine | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("runtime_load_failed"));
    document.head.appendChild(s);
  });
}

function loadRuntime(): Promise<Runtime> {
  if (!runtime) {
    runtime = (async () => {
      try {
        await loadScript(`${BASE}tvmjs_runtime.wasi.js`);
        await loadScript(`${BASE}tvmjs.bundle.js`);
        const tok = await import(/* webpackIgnore: true */ `${BASE}tokenizers-wasm/tokenizers_wasm.js`);
        await tok.default();
        const sd = await import(/* webpackIgnore: true */ `${BASE}sd_stable_diffusion.js`);
        const g = globalThis as any;
        if (!g.tvmjs || !g.EmccWASI || !sd.StableDiffusionPipeline) throw new Error("runtime_load_failed");
        return { tvm: g.tvmjs, EmccWASI: g.EmccWASI, SDPipeline: sd, Tokenizer: tok.TokenizerWasm };
      } catch (e) {
        runtime = null;
        throw e;
      }
    })();
  }
  return runtime;
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// A browser can expose navigator.gpu and still have no adapter to run on (a
// virtual machine, a blocklisted driver): ask for the adapter before anything
// is downloaded, so such a visitor is answered at once instead of waiting.
export async function deviceSupport(): Promise<"webgpu" | "none"> {
  if (typeof navigator === "undefined" || !("gpu" in navigator) || !navigator.gpu) return "none";
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return "none";
    // A software adapter (SwiftShader in a VM or a CI browser) reports itself as a
    // fallback adapter: the real model cannot run on it, so such a visitor gets the
    // honest simplified mode at once instead of a doomed multi-gigabyte download.
    const fallback = (adapter as unknown as { isFallbackAdapter?: boolean }).isFallbackAdapter;
    return fallback === true ? "none" : "webgpu";
  } catch {
    return "none";
  }
}

export class SdEngine {
  readonly device: Device;
  private rt: Runtime;
  private pipeline: any;
  private canvas: HTMLCanvasElement;
  ready = false;

  private constructor(rt: Runtime, device: Device) {
    this.rt = rt;
    this.device = device;
    this.canvas = document.createElement("canvas");
    (globalThis as any).tattooSdCanvas = this.canvas;
  }

  /** Builds (once per page) the engine: runtime, adapter, weights, shaders. */
  static async create(onProgress: (p: Progress) => void, device: Device, signal?: AbortSignal): Promise<SdEngine> {
    if (instance?.ready) return instance;
    onProgress({ stage: "runtime", label: "", percent: null });
    const rt = await loadRuntime();
    signal?.throwIfAborted();
    const wasm = await (await fetch(`${BASE}stable_diffusion_webgpu.wasm`)).arrayBuffer();
    signal?.throwIfAborted();
    const tvm = await rt.tvm.instantiate(new Uint8Array(wasm), new rt.EmccWASI());
    let dev: any;
    try {
      dev = await tvm.detectGPUDevice();
      if (dev === undefined) throw new Error("no_adapter");
    } catch (e) {
      throw new Error("no_adapter:" + String((e as Error)?.message ?? e).slice(0, 160));
    }
    tvm.initContext(dev.device, dev.buffer);
    const cache = new rt.tvm.ArtifactCache("tattoo-sd-v1-5");
    const manifestBuf = await (await fetch(WEIGHTS_URL)).arrayBuffer();
    signal?.throwIfAborted();
    if ((await sha256Hex(manifestBuf)) !== WEIGHTS_SHA256) throw new Error("weights_failed");
    const records = JSON.parse(new TextDecoder().decode(manifestBuf)).records as { nbytes: number }[];
    const totalBytes = records.reduce((n, r) => n + r.nbytes, 0);
    tvm.registerInitProgressCallback((report: any) => {
      const bytes = Math.round((report.progress ?? 0) * totalBytes);
      onProgress({ stage: "weights", label: "", percent: Math.min(99, Math.round((report.progress ?? 0) * 100)), bytes, totalBytes });
    });
    try {
      // Every shard is checked against the sha256_hash in the pinned cache manifest before it is stored.
      await tvm.fetchNDArrayCacheInternal(WEIGHTS_URL, records, dev.device, cache);
    } catch (e) {
      throw new Error("weights_failed");
    }
    signal?.throwIfAborted();
    onProgress({ stage: "compile", label: "", percent: null });
    const schedulers = await Promise.all(
      ["scheduler_dpm_solver_multistep_consts.json", "scheduler_pndm_consts.json"].map((n) => fetch(`${BASE}${n}`).then((r) => r.json())),
    );
    const tokenizer = new rt.Tokenizer(await (await fetch(`${BASE}tokenizer.json`)).text());
    const engine = new SdEngine(rt, device);
    engine.pipeline = tvm.withNewScope(() => new rt.SDPipeline.StableDiffusionPipeline(tvm, tokenizer, schedulers, tvm.cacheMetadata));
    await engine.pipeline.asyncLoadWebGPUPiplines();
    signal?.throwIfAborted();
    engine.ready = true;
    instance = engine;
    return engine;
  }

  /** Draws one 512×512 sketch; returns a PNG data URL. */
  async generate(prompt: string, negPrompt: string, onStep: (p: Progress) => void, signal?: AbortSignal): Promise<string> {
    const t0 = performance.now();
    const cb = (stage: string, counter: number, numSteps: number, total: number) => {
      signal?.throwIfAborted();
      const pct = stage === "vae" ? 99 : Math.round((counter / total) * 100);
      onStep({ stage: "run", label: stage, percent: Math.min(99, pct) });
    };
    try {
      await this.pipeline.generate(prompt, negPrompt, cb, 1, -1);
    } catch (e) {
      if (signal?.aborted) throw new Error("aborted");
      throw new Error("run_failed");
    }
    const url = this.canvas.toDataURL("image/png");
    void t0;
    if (!url || url.length < 2000) throw new Error("run_failed");
    return url;
  }
}
