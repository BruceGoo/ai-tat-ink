"use client";

// AI 纹身生成 参考 Tat Ink: the free tool. Four tattoo sketches from one idea, drawn on the
// visitor's own device by an open text-to-image model (sd-turbo): nothing is uploaded.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";

const STYLES = ["线条纹身", "传统纹身", "水彩纹身", "极简纹身", "黑灰纹身", "新传统纹身", "几何纹身", "小清新纹身"];
const PARTS = ["前臂", "大臂", "肩胛", "手腕", "小腿", "后背", "胸口", "脚踝"];
const COUNT = 4;
const MODEL = "onnx-community/sd-turbo";
const STYLE_EN: Record<string, string> = {
  线条纹身: "fine line tattoo", 传统纹身: "american traditional tattoo", 水彩纹身: "watercolor tattoo",
  极简纹身: "minimalist tattoo", 黑灰纹身: "black and grey tattoo", 新传统纹身: "neo-traditional tattoo",
  几何纹身: "geometric tattoo", 小清新纹身: "delicate small tattoo",
};

type Sketch = { id: number; url: string; prompt: string };

type Stage = { label: string; percent: number | null };

const hasWebGpu = () => typeof navigator !== "undefined" && "gpu" in navigator && Boolean(navigator.gpu);

export default function TattooSketch() {
  const id = useId();
  const [idea, setIdea] = useState("");
  const [style, setStyle] = useState(STYLES[0]);
  const [part, setPart] = useState(PARTS[0]);
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [error, setError] = useState<string>();
  const [stage, setStage] = useState<Stage>({ label: "", percent: null });
  const [sketches, setSketches] = useState<Sketch[]>([]);
  const [modelReady, setModelReady] = useState(false);
  const pipe = useRef<{ __call: (args: Record<string, unknown>) => Promise<{ data?: Array<{ url: string }> }> } | null>(null);
  const running = useRef(false);

  useEffect(() => {
    try { setIdea(localStorage.getItem("tattoo-idea") ?? ""); } catch { /* private mode: nothing kept */ }
  }, []);
  useEffect(() => { try { if (idea) localStorage.setItem("tattoo-idea", idea); } catch { /* not kept */ } }, [idea]);

  const promptFor = (text: string) =>
    `${text.trim()}, ${STYLE_EN[style] ?? style} design for the ${part}, clean tattoo flash sheet drawing, bold clear outline, plain white background`;

  async function run(e: FormEvent) {
    e.preventDefault();
    if (!idea.trim() || running.current) return;
    const text = idea.trim();
    const prompt = promptFor(text);
    running.current = true;
    setSketches([]);
    setState("working");
    setError(undefined);
    try {
      if (!hasWebGpu()) throw new Error("no_webgpu");
      if (!pipe.current) {
        setStage({ label: `首次使用：下载开源模型（约 2 GB，只下载这一次，之后留在你的浏览器里）`, percent: 0 });
        const moduleName = "@huggingface/transformers";
        const mod = await import(moduleName);
        pipe.current = await mod.pipeline("text-to-image", MODEL, {
          device: "webgpu",
          dtype: "fp16",
          progress_callback: (p: { status?: string; progress?: number; file?: string }) => {
            if (p.progress != null && p.status === "progress") {
              setStage({ label: `下载开源模型（约 2 GB，只下载这一次）：${p.file ?? ""}`, percent: Math.round(p.progress) });
            }
          },
        });
        setModelReady(true);
      }
      const out: Sketch[] = [];
      for (let n = 1; n <= COUNT; n++) {
        setStage({ label: `正在设备上画第 ${n} / ${COUNT} 张草图`, percent: Math.round(((n - 1) / COUNT) * 100) });
        const result = await pipe.current.__call({ prompt, num_inference_steps: 1, guidance_scale: 0.0, seed: Date.now() + n });
        const url = result.data?.[0]?.url;
        if (!url) throw new Error("provider_error");
        out.push({ id: n, url, prompt });
        setSketches([...out]);
      }
      setStage({ label: `4 张草图已完成`, percent: 100 });
      setState("success");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(code === "no_webgpu" ? "no_webgpu" : "provider_error");
      setState("error");
    } finally {
      running.current = false;
    }
  }

  const download = (sketch: Sketch) => {
    const a = document.createElement("a");
    a.href = sketch.url;
    a.download = `tattoo-sketch-${sketch.id}.png`;
    a.click();
  };

  const input = (
    <form onSubmit={run} className="ss-stack">
      <Field label="想纹什么" htmlFor={`${id}-idea`}>
        <textarea id={`${id}-idea`} name="idea" rows={3} required maxLength={300} placeholder="例：一枝线性百合，线条干净，旁边一个小日期" value={idea} onChange={(e) => setIdea(e.target.value)} />
      </Field>
      <Fields columns={2}>
        <Field label="风格" htmlFor={`${id}-style`}>
          <select id={`${id}-style`} name="style" value={style} onChange={(e) => setStyle(e.target.value)}>{STYLES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="部位" htmlFor={`${id}-part`}>
          <select id={`${id}-part`} name="body-part" value={part} onChange={(e) => setPart(e.target.value)}>{PARTS.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
      </Fields>
      <PrimaryAction type="submit" disabled={!idea.trim() || state === "working"} hint="先写下想纹的东西">
        {state === "working" ? "正在出图…" : "生成 4 张草图"}
      </PrimaryAction>
    </form>
  );

  const result = sketches.length ? (
    <div className="ss-sketches" data-count={sketches.length}>
      {sketches.map((s) => (
        <figure className="ss-sketch" data-sketch={s.id} key={s.id}>
          <img src={s.url} alt={`纹身草图 ${s.id}：${s.prompt}`} width={512} height={512} />
          <figcaption>
            <span>草图 {s.id} · 512×512</span>
            <button type="button" className="ss-secondary" onClick={() => download(s)}>下载这张</button>
          </figcaption>
        </figure>
      ))}
    </div>
  ) : (
    <p className="ss-hint" data-state="empty">{modelReady ? "模型已就绪，写一句想法就能出图。" : "写一句想法，按「生成 4 张草图」。"}</p>
  );

  return (
    <ToolFrame id="tattoo-sketch" label="纹身草图生成器" input={input} result={result} state={state} error={error} data-capability="tattoo-sketch" data-operation="tattoo-sketch">
      {state === "working" ? (
        <div className="ss-progress" role="status" aria-live="polite">
          <p>{stage.label}</p>
          <progress max={100} value={stage.percent ?? undefined} />
        </div>
      ) : null}
      {state === "error" ? (
        <p className="ss-hint" role="alert">
          {error === "no_webgpu"
            ? "这个浏览器不能在设备上出图：需要支持 WebGPU 的浏览器（新版 Chrome 或 Edge），手机和 Safari 暂不支持。"
            : "这次没画出来。请刷新页面再试一次；一直失败时，把你的想法和浏览器写在联系页告诉我们。"}
        </p>
      ) : null}
    </ToolFrame>
  );
}
