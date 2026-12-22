"use client";

// AI 纹身生成 参考 Tat Ink: the free tool. Four tattoo sketches from one idea, drawn on the
// visitor's own device by an open model (SD 1.5 on WebGPU): nothing is uploaded.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import { SdEngine, deviceSupport, type Progress } from "@/lib/sd-engine";
import { renderFallbackSketch } from "@/lib/sketch-fallback";

export const SKETCH_STYLES = [
  { id: "ink", en: "fine line single needle tattoo design" },
  { id: "old-school", en: "american old school tattoo flash, bold black outlines" },
  { id: "geometric", en: "geometric tattoo design, precise shapes" },
  { id: "minimal", en: "minimalist tattoo design" },
  { id: "watercolor", en: "watercolor tattoo design" },
  { id: "black-grey", en: "black and grey tattoo design, soft shading" },
  { id: "neo-traditional", en: "neo-traditional tattoo design" },
  { id: "botanical", en: "botanical tattoo design, leaves and flowers" },
] as const;
export const PLACEMENTS = ["wrist", "forearm", "upper-arm", "shoulder", "calf", "back", "chest", "ankle"] as const;

const VARIANTS = ["", "symmetrical composition", "small and compact composition", "flowing vertical composition"];
const NEGATIVE = "photo, photograph, realistic skin, color, blurry, text, letters, watermark, deformed, cropped, human, body";
const COUNT = 4;

type Stage = "idle" | "downloading" | "running" | "done" | "error";
type Sketch = { id: number; url: string; stencil: string; prompt: string };
type Strings = Record<string, string>;

function toStencil(url: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d");
      if (!ctx) return resolve(url);
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        const v = l < 150 ? 20 : 255;
        px[i] = v; px[i + 1] = v; px[i + 2] = v;
      }
      ctx.putImageData(d, 0, 0);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

export default function TattooSketch({ strings }: { strings: Strings }) {
  const t = (k: string) => strings[k];
  const id = useId();
  const [idea, setIdea] = useState("");
  const [style, setStyle] = useState<string>("ink");
  const [placement, setPlacement] = useState<string>("forearm");
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [current, setCurrent] = useState(1);
  const [sketches, setSketches] = useState<Sketch[]>([]);
  const [view, setView] = useState<"sketch" | "stencil">("sketch");
  const [engineKind, setEngineKind] = useState<"webgpu" | "cpu">("webgpu");
  const engine = useRef<SdEngine | null>(null);
  const abort = useRef<AbortController | null>(null);
  const running = useRef(false);
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setIdea(localStorage.getItem("tattoo-idea") ?? ""); } catch { /* private mode: nothing kept */ }
  }, []);
  useEffect(() => { try { if (idea) localStorage.setItem("tattoo-idea", idea); } catch { /* not kept */ } }, [idea]);
  useEffect(() => () => abort.current?.abort(), []);

  const promptFor = (n: number) => {
    const en = SKETCH_STYLES.find((s) => s.id === style)?.en ?? style;
    return `${idea.trim()}, ${en}${VARIANTS[n - 1] ? `, ${VARIANTS[n - 1]}` : ""}, tattoo flash drawing on plain white paper, clean black linework, centered`;
  };

  const onProgress = useCallback((p: Progress) => {
    setProgress(p);
    if (p.stage === "weights") setStage("downloading");
  }, []);

  async function run(e: FormEvent) {
    e.preventDefault();
    if (running.current) return;
    if (!idea.trim()) { document.getElementById(`${id}-idea`)?.focus(); return; }
    running.current = true;
    setProgress({ stage: "weights", label: t("checkingDevice"), percent: null });
    const device = await deviceSupport();
    if (device === "none") {
      try { await runCpu(); } catch (err) { setError(err instanceof Error && err.message ? err.message : "run_failed"); setStage("error"); running.current = false; }
      return;
    }
    setEngineKind("webgpu");
    abort.current?.abort();
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setSketches([]);
    setError("");
    setCurrent(1);
    setStage("downloading");
    setProgress({ stage: "runtime", label: "", percent: null });
    try {
      engine.current ??= await SdEngine.create(onProgress, device, signal);
      if (engine.current.device !== device) { engine.current = null; engine.current = await SdEngine.create(onProgress, device, signal); }
      const out: Sketch[] = [];
      for (let n = 1; n <= COUNT; n++) {
        setCurrent(n);
        const prompt = promptFor(n);
        const url = await engine.current.generate(prompt, NEGATIVE, (p) => { setStage("running"); setProgress(p); }, signal);
        const stencil = await toStencil(url);
        out.push({ id: n, url, stencil, prompt });
        setSketches([...out]);
      }
      setStage("done");
      setProgress({ stage: "run", label: "", percent: 100 });
      requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code !== "aborted") {
        if (code.startsWith("no_adapter")) {
          try { await runCpu(); } catch (err2) { setError(err2 instanceof Error && err2.message ? err2.message : "run_failed"); setStage("error"); }
          return;
        }
        setError(code || "run_failed"); setStage("error");
      }
    } finally {
      running.current = false;
    }
  }

  // The simplified mode: a browser-drawn示意线稿 for devices without WebGPU.
  async function runCpu() {
    setEngineKind("cpu");
    abort.current?.abort();
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setSketches([]);
    setError("");
    setCurrent(1);
    setStage("running");
    try {
      const en = SKETCH_STYLES.find((s) => s.id === style)?.en ?? style;
      const out: Sketch[] = [];
      for (let n = 1; n <= COUNT; n++) {
        setCurrent(n);
        setProgress({ stage: "run", label: "cpu", percent: Math.round(((n - 1) / COUNT) * 100) });
        await new Promise((r) => setTimeout(r, 350));
        if (signal.aborted) return;
        const prompt = promptFor(n);
        const url = renderFallbackSketch({ idea: idea.trim(), style, placement, variant: n, label: `${styleLabel(style)} · ${partLabel(placement)}` });
        const stencil = await toStencil(url);
        out.push({ id: n, url, stencil, prompt });
        setSketches([...out]);
        setCurrent(n + 1);
      }
      if (signal.aborted) return;
      setStage("done");
      setProgress({ stage: "run", label: "cpu", percent: 100 });
      requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } catch (err) {
      if (!(err instanceof Error && err.message === "aborted")) throw err;
    }
  }

  const stop = () => { abort.current?.abort(); running.current = false; setStage(sketches.length ? "done" : "idle"); };

  const download = (sketch: Sketch, what: "sketch" | "stencil") => {
    const a = document.createElement("a");
    a.href = what === "stencil" ? sketch.stencil : sketch.url;
    a.download = `tattoo-sketch-${sketch.id}${what === "stencil" ? "-stencil" : ""}.png`;
    a.click();
  };

  const busy = stage === "downloading" || stage === "running";
  const frameState = stage === "done" ? "success" : busy ? "working" : stage === "error" ? "error" : "idle";
  const styleLabel = (sid: string) => t(`style.${sid}`);
  const partLabel = (p: string) => t(`placement.${p}`);

  const input = (
    <form onSubmit={run} className="ss-stack">
      <Field label={t("ideaLabel")} htmlFor={`${id}-idea`}>
        <textarea id={`${id}-idea`} name="idea" data-tool-input="idea" rows={3} required maxLength={300} placeholder={t("ideaPlaceholder")} value={idea} onChange={(e) => setIdea(e.target.value)} />
      </Field>
      <Fields columns={2}>
        <Field label={t("styleLabel")} htmlFor={`${id}-style`}>
          <select id={`${id}-style`} name="style" data-tool-input="style" value={style} onChange={(e) => setStyle(e.target.value)}>
            {SKETCH_STYLES.map((s) => <option key={s.id} value={s.id}>{styleLabel(s.id)}</option>)}
          </select>
        </Field>
        <Field label={t("placementLabel")} htmlFor={`${id}-part`}>
          <select id={`${id}-part`} name="placement" data-tool-input="placement" value={placement} onChange={(e) => setPlacement(e.target.value)}>
            {PLACEMENTS.map((p) => <option key={p} value={p}>{partLabel(p)}</option>)}
          </select>
        </Field>
      </Fields>
      <PrimaryAction type="submit" data-tool-primary className={idea.trim() ? undefined : "ss-not-ready"}>
        {busy ? t("busy") : idea.trim() ? t("start") : t("startNotReady")}
      </PrimaryAction>
      {busy ? <button type="button" className="ss-secondary" onClick={stop}>{t("stop")}</button> : null}
    </form>
  );

  const progressText = (p: Progress | null, n: number): string => {
    if (!p) return "";
    if (p.stage === "runtime") return t("loadingRuntime");
    if (p.stage === "weights") return t("downloading") + (p.percent != null ? ` ${p.percent}%` : "");
    if (p.stage === "compile") return t("compiling");
    if (p.label === "cpu") return t("drawingCpu").replace("{n}", String(n)) + (p.percent != null && p.percent < 100 ? ` ${p.percent}%` : "");
    return t("drawing").replace("{n}", String(n)) + (p.percent != null ? ` ${p.percent}%` : "");
  };

  const result = sketches.length ? (
    <div className="ss-sketches" data-sketch-grid data-state={stage} data-count={sketches.length} ref={outputRef} data-tool-output>
      <div className="ss-sketch-tools" role="group" aria-label={t("viewLabel")}>
        <button type="button" className={`ss-chip${view === "sketch" ? " is-on" : ""}`} aria-pressed={view === "sketch"} onClick={() => setView("sketch")}>{t("viewSketch")}</button>
        <button type="button" className={`ss-chip${view === "stencil" ? " is-on" : ""}`} aria-pressed={view === "stencil"} onClick={() => setView("stencil")}>{t("viewStencil")}</button>
      </div>
      <p className="ss-hint">{stage === "done" ? (engineKind === "cpu" ? t("cpuDoneHint") : t("doneHint")) : engineKind === "cpu" ? t("cpuPartialHint") : t("partialHint")}</p>
      <div className="ss-sketch-row">
        {sketches.map((s) => (
          <figure className="ss-sketch" key={s.id}>
            <img src={view === "stencil" ? s.stencil : s.url} alt={t("sketchAlt").replace("{n}", String(s.id)).replace("{idea}", idea.trim())} width={512} height={512} data-sketch={s.id} />
            <figcaption>
              <button type="button" className="ss-secondary" onClick={() => download(s, "sketch")}>{t("download")}</button>
              <button type="button" className="ss-secondary" onClick={() => download(s, "stencil")}>{t("downloadStencil")}</button>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  ) : (
    <div className="ss-sketches" data-sketch-grid data-state={stage} data-count={0} ref={outputRef} data-tool-output>
      {stage === "error" ? (
        <p className="ss-hint" role="alert">
          {error.startsWith("no_adapter") ? t("noAdapter") : error === "weights_failed" || error === "runtime_load_failed" ? t("loadFailed") : t("runFailed")}
        </p>
      ) : stage === "downloading" || stage === "running" ? (
        <div className="ss-progress" role="status" aria-live="polite">
          <p>{progressText(progress, current)}</p>
          <progress max={100} value={progress?.percent ?? undefined} />
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="ss-tool-root" data-tool-root data-capability="four-sketches" data-operation="four-sketches" data-engine={engineKind} data-state={frameState} data-error={error || undefined} data-task-reason={stage === "error" ? error || "run_failed" : undefined}>
    <ToolFrame id="tattoo-sketch" label={t("frameLabel")} input={input} result={result} state={frameState} error={error || undefined}>
      {busy && sketches.length ? (
        <div className="ss-progress" role="status" aria-live="polite">
          <p>{progressText(progress, current)}</p>
          <progress max={100} value={progress?.percent ?? undefined} />
        </div>
      ) : null}
    </ToolFrame>
    </div>
  );
}
