"use client";

// AI 纹身生成 参考 Tat Ink: the free tool. Four tattoo sketches from one idea, drawn on the
// visitor's own device: the open SD 1.5 model on a WebGPU device, and the honest simplified
// line-art mode (lib/sketch-fallback) on every device without a WebGPU adapter. Nothing a
// visitor writes or gets leaves the device, either way.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import { SdEngine, deviceSupport, type Progress } from "@/lib/sd-engine";
import { renderFallbackSketch } from "@/lib/sketch-fallback";

export type SketchStyle = { id: string; key: string; en: string };
export type Placement = { id: string; key: string };

/** The styles the tool offers: the id feeds the prompt (en), the key is the label. */
export const SKETCH_STYLES: readonly SketchStyle[] = [
  { id: "ink", key: "styleInk", en: "fine line single needle tattoo design, clean thin black linework" },
  { id: "old-school", key: "styleOldSchool", en: "american traditional tattoo flash, bold outlines" },
  { id: "geometric", key: "styleGeometric", en: "geometric tattoo design, precise lines and shapes" },
  { id: "minimal", key: "styleMinimal", en: "minimalist tattoo design, few clean strokes" },
  { id: "watercolor", key: "styleWatercolor", en: "watercolor tattoo design, soft ink splashes" },
  { id: "black-grey", key: "styleBlackGrey", en: "black and grey realism tattoo design, smooth shading" },
  { id: "neo-traditional", key: "styleNeoTraditional", en: "neotraditional tattoo illustration, rich detail" },
  { id: "botanical", key: "styleBotanical", en: "botanical tattoo design, delicate plants and vines" },
];

/** Where on the body: the id feeds the prompt, the key is the label. */
export const PLACEMENTS: readonly Placement[] = [
  { id: "wrist", key: "placementWrist" },
  { id: "forearm", key: "placementForearm" },
  { id: "upper-arm", key: "placementUpperArm" },
  { id: "shoulder", key: "placementShoulder" },
  { id: "calf", key: "placementCalf" },
  { id: "back", key: "placementBack" },
  { id: "chest", key: "placementChest" },
  { id: "ankle", key: "placementAnkle" },
];

const VARIANTS = ["", "symmetrical composition", "small and compact composition", "flowing vertical composition"];
const NEGATIVE = "photo, photograph, realistic skin, color, blurry, text, letters, watermark, deformed, cropped, human, body";
const COUNT = 4;
type Stage = "idle" | "downloading" | "running" | "done" | "error";
type EngineKind = "webgpu" | "sketch_fallback";
type Sketch = { id: number; url: string; stencil: string; prompt: string };
type Strings = Record<string, string>;

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("stencil_failed"));
    img.src = url;
  });
}

/** A sketch as clean black-and-white line art (no grey), from the same pixels. */
async function toStencil(url: string): Promise<string> {
  const img = await loadImg(url);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || 512;
  c.height = img.naturalHeight || 512;
  const ctx = c.getContext("2d");
  if (!ctx) return url;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const frame = ctx.getImageData(0, 0, c.width, c.height);
  const px = frame.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const v = lum > 160 ? 255 : 0;
    px[i] = v; px[i + 1] = v; px[i + 2] = v; px[i + 3] = 255;
  }
  ctx.putImageData(frame, 0, 0);
  return c.toDataURL("image/png");
}

function download(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

export default function TattooSketch({ strings, variant = "home" }: { strings: Strings; variant?: "home" | "cover-up" }) {
  const t = (k: string): string => strings[k] ?? k;
  const id = useId();
  const [idea, setIdea] = useState<string>(t("sampleIdea"));
  const [style, setStyle] = useState("ink");
  const [placement, setPlacement] = useState("forearm");
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [current, setCurrent] = useState(1);
  const [sketches, setSketches] = useState<Sketch[]>([]);
  const [view, setView] = useState<"sketch" | "stencil">("sketch");
  const [engineKind, setEngineKind] = useState<EngineKind | null>(null);
  const [openingPreview, setOpeningPreview] = useState(false);
  const [openingOnWebgpu, setOpeningOnWebgpu] = useState(false);
  const engine = useRef<SdEngine | null>(null);
  const abort = useRef<AbortController | null>(null);
  const running = useRef(false);
  const kept = useRef(0);
  const outputRef = useRef<HTMLDivElement>(null);

  // A returning visitor's own idea comes back; a first visit opens on the worked
  // example. Either way the opening idea is already filled in, so its four sheets
  // are drawn at once — the tool's own simplified line-art mode, labeled as such —
  // so the first screen shows a real result instead of an empty frame. On a device
  // that can run the model, the button still generates the finer model output.
  useEffect(() => {
    let keptIdea = "";
    try {
      keptIdea = localStorage.getItem("tattoo-idea") ?? "";
    } catch { /* private mode: nothing kept */ }
    const opening = (keptIdea || t("sampleIdea")).trim();
    if (keptIdea) setIdea(keptIdea);
    if (!opening) return;
    let dead = false;
    void (async () => {
      let onWebgpu = false;
      try {
        onWebgpu = (await deviceSupport()) === "webgpu";
      } catch { onWebgpu = false; }
      const out: Sketch[] = [];
      for (let n = 1; n <= COUNT; n++) {
        if (dead || running.current) return;
        const url = renderFallbackSketch({ idea: opening, style, placement, variant: n, label: t("fallbackSheetLabel").replace("{n}", String(n)) });
        const stencil = await toStencil(url).catch(() => url);
        out.push({ id: n, url, stencil, prompt: "" });
      }
      if (dead || running.current) return;
      setEngineKind("sketch_fallback");
      setSketches(out);
      setOpeningPreview(true);
      setOpeningOnWebgpu(onWebgpu);
      setStage("done");
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      if (idea) localStorage.setItem("tattoo-idea", idea);
    } catch { /* not kept */ }
  }, [idea]);
  useEffect(() => () => abort.current?.abort(), []);

  const onProgress = useCallback((p: Progress) => {
    setProgress(p);
    if (p.stage === "weights") setStage("downloading");
  }, []);

  const promptFor = (n: number): string => {
    const s = SKETCH_STYLES.find((x) => x.id === style)?.en ?? "";
    const place = PLACEMENTS.find((x) => x.id === placement)?.id ?? "";
    return `tattoo design on white background, ${idea.trim()}, ${s}, ${place} placement, ${VARIANTS[n]}`.replace(/\s+/g, " ").trim();
  };

  // The honest fallback: no WebGPU here, so the simplified line-art mode draws the four
  // sheets in the browser, each labeled as an illustration, never passed off as model output.
  const runFallback = useCallback(async (signal: AbortSignal) => {
    setEngineKind("sketch_fallback");
    setStage("running");
    setProgress({ stage: "run", label: t("fallbackStage").replace("{n}", "1"), percent: 0 });
    const out: Sketch[] = [];
    kept.current = 0;
    for (let n = 1; n <= COUNT; n++) {
      signal.throwIfAborted();
      setCurrent(n);
      setProgress({ stage: "run", label: t("fallbackStage").replace("{n}", String(n)), percent: Math.round(((n - 1) / COUNT) * 100) });
      await new Promise((r) => setTimeout(r, 160));
      signal.throwIfAborted();
      const url = renderFallbackSketch({ idea: idea.trim(), style, placement, variant: n, label: t("fallbackSheetLabel").replace("{n}", String(n)) });
      const stencil = await toStencil(url).catch(() => url);
      out.push({ id: n, url, stencil, prompt: "" });
      kept.current = out.length;
      setSketches([...out]);
      setProgress({ stage: "run", label: t("fallbackStage").replace("{n}", String(n)), percent: Math.round((n / COUNT) * 100) });
    }
  }, [idea, style, placement, strings]);

  async function run(e: FormEvent) {
    e.preventDefault();
    if (running.current) return;
    if (!idea.trim()) {
      setFieldError(t("needIdeaError"));
      setStage("error");
      requestAnimationFrame(() => document.getElementById(`${id}-idea`)?.focus());
      return;
    }
    running.current = true;
    kept.current = 0;
    setFieldError("");
    setError("");
    abort.current?.abort();
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setSketches([]);
    setOpeningPreview(false);
    setCurrent(1);
    setStage("downloading");
    setProgress({ stage: "weights", label: t("checkingDevice"), percent: null });
    const finish = () => {
      setStage("done");
      setProgress({ stage: "run", label: "", percent: 100 });
      requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    };
    try {
      const device = await deviceSupport();
      if (device === "none") {
        await runFallback(signal);
        finish();
        return;
      }
      setEngineKind("webgpu");
      setProgress({ stage: "runtime", label: "", percent: null });
      engine.current ??= await SdEngine.create(onProgress, device, signal);
      if (engine.current.device !== device) {
        engine.current = null;
        engine.current = await SdEngine.create(onProgress, device, signal);
      }
      const out: Sketch[] = [];
      for (let n = 1; n <= COUNT; n++) {
        setCurrent(n);
        const prompt = promptFor(n);
        const url = await engine.current.generate(prompt, NEGATIVE, (p) => { setStage("running"); setProgress(p); }, signal);
        const stencil = await toStencil(url).catch(() => url);
        out.push({ id: n, url, stencil, prompt });
        kept.current = out.length;
        setSketches([...out]);
      }
      finish();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "aborted") {
        setStage(kept.current ? "done" : "idle");
        setProgress(null);
      } else if (code.startsWith("no_adapter")) {
        // The adapter looked usable but gave out: fall back, same honest labeling.
        try {
          await runFallback(signal);
          finish();
        } catch {
          setStage(kept.current ? "done" : "idle");
          setProgress(null);
        }
      } else {
        setError(code || "run_failed");
        setStage("error");
      }
    } finally {
      running.current = false;
    }
  }

  const stop = () => {
    abort.current?.abort();
    running.current = false;
    setStage(kept.current ? "done" : "idle");
    setProgress(null);
  };

  const progressText = (p: Progress | null, n: number): string => {
    if (!p) return "";
    if (p.label) return p.label;
    if (p.stage === "runtime") return t("loadingRuntime");
    if (p.stage === "weights") return `${t("downloading")}${p.percent != null ? ` ${p.percent}%` : ""}`;
    if (p.stage === "compile") return t("compiling");
    return `${t("drawing").replace("{n}", String(n))}${p.percent != null ? ` ${p.percent}%` : ""}`;
  };

  const fillSample = (sampleIdea: string) => {
    setIdea(sampleIdea);
    setFieldError("");
    requestAnimationFrame(() => document.getElementById(`${id}-idea`)?.focus());
  };

  const busy = stage === "downloading" || stage === "running";
  const frameState = stage === "done" ? "success" : busy ? "working" : stage === "error" || fieldError ? "error" : "idle";
  const taskReason = stage === "error" ? error || "run_failed" : fieldError ? "empty_idea" : undefined;

  const input = (
    <>
      {/* The primary action is a direct child of the frame's first .ss-tool-part
          (the kit's widened-hero-button rule targets that shape); the fields stay
          in a form the button targets by id. */}
      <form id={`${id}-form`} className="ss-stack" onSubmit={run} noValidate>
      <Field label={variant === "cover-up" ? t("ideaLabelCover") : t("ideaLabel")} htmlFor={`${id}-idea`}>
        <textarea
          id={`${id}-idea`}
          name="idea"
          data-tool-input="idea"
          rows={3}
          aria-required="true"
          maxLength={300}
          placeholder={variant === "cover-up" ? t("ideaPlaceholderCover") : t("ideaPlaceholder")}
          value={idea}
          onChange={(e) => { setIdea(e.target.value); if (fieldError) setFieldError(""); }}
        />
        {fieldError ? <p className="ss-field-error" role="alert">{fieldError}</p> : null}
      </Field>
      <Fields columns={2}>
        <Field label={t("styleLabel")} htmlFor={`${id}-style`}>
          <select id={`${id}-style`} name="style" data-tool-input="style" value={style} onChange={(e) => setStyle(e.target.value)}>
            {SKETCH_STYLES.map((s) => <option key={s.id} value={s.id}>{t(s.key)}</option>)}
          </select>
        </Field>
        <Field label={t("placementLabel")} htmlFor={`${id}-placement`}>
          <select id={`${id}-placement`} name="placement" data-tool-input="placement" value={placement} onChange={(e) => setPlacement(e.target.value)}>
            {PLACEMENTS.map((p) => <option key={p.id} value={p.id}>{t(p.key)}</option>)}
          </select>
        </Field>
      </Fields>
      </form>
      <PrimaryAction
        type="submit"
        form={`${id}-form`}
        data-tool-primary
        className={idea.trim() ? undefined : "ss-not-ready"}
      >
        {busy ? t("busy") : idea.trim() ? t("start") : t("startNotReady")}
      </PrimaryAction>
      {busy ? <button type="button" className="ss-secondary" data-tool-stop onClick={stop}>{t("stop")}</button> : null}
    </>
  );

  const result = (
    <div className="ss-sketches" data-sketch-grid data-state={stage} data-count={sketches.length} ref={outputRef} data-tool-output>
      {stage === "error" ? (
        <p className="ss-hint" role="alert">{error === "weights_failed" || error === "runtime_load_failed" ? t("loadFailed") : t("runFailed")}</p>
      ) : busy && !sketches.length ? (
        <div className="ss-progress" role="status" aria-live="polite">
          <p>{progressText(progress, current)}</p>
          <progress max={100} value={progress?.percent ?? undefined} />
        </div>
      ) : sketches.length ? (
        <>
          <div className="ss-sketch-tools">
            <span className="ss-chipset" role="group" aria-label={t("viewLabel")}>
              <button type="button" className={`ss-chip${view === "sketch" ? " is-on" : ""}`} aria-pressed={view === "sketch"} onClick={() => setView("sketch")}>{t("viewSketch")}</button>
              <button type="button" className={`ss-chip${view === "stencil" ? " is-on" : ""}`} aria-pressed={view === "stencil"} onClick={() => setView("stencil")}>{t("viewStencil")}</button>
            </span>
          </div>
          {engineKind === "sketch_fallback" ? <p className="ss-hint ss-fallback-note" data-engine-note="sketch_fallback">{openingPreview && openingOnWebgpu ? t("previewNotice") : t("fallbackNotice")}</p> : null}
          {kept.current > 0 && kept.current < COUNT ? <p className="ss-hint">{t("partialHint")}</p> : null}
          <div className="ss-sketch-row">
            {sketches.map((s) => (
              <figure className="ss-sketch" key={s.id}>
                <img
                  src={view === "stencil" ? s.stencil : s.url}
                  alt={`${t("sketchAlt").replace("{n}", String(s.id)).replace("{idea}", idea.trim())} · ${view === "stencil" ? t("viewStencil") : t("viewSketch")}`}
                  width={512}
                  height={512}
                  loading="lazy"
                  decoding="async"
                />
                <figcaption className="ss-sketch-actions">
                  <button
                    type="button"
                    className="ss-secondary"
                    data-shipsite-export={view === "stencil" ? "stencil" : "sketch"}
                    onClick={() => view === "stencil" ? download(s.stencil, `tattoo-stencil-${s.id}.png`) : download(s.url, `tattoo-sketch-${s.id}.png`)}
                  >{t("download")}</button>
                </figcaption>
              </figure>
            ))}
          </div>
          {stage === "done" ? <p className="ss-hint">{t("doneHint")}</p> : null}
        </>
      ) : null}
      {busy && sketches.length ? (
        <div className="ss-progress" role="status" aria-live="polite">
          <p>{progressText(progress, current)}</p>
          <progress max={100} value={progress?.percent ?? undefined} />
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      className="ss-tool-root"
      data-tool-root
      data-capability="four-sketches"
      data-operation="four-sketches"
      data-mode="pattern"
      data-surface={variant}
      data-engine={engineKind ?? undefined}
      data-state={frameState}
      data-error={error || undefined}
      data-task-reason={taskReason}
    >
      <ToolFrame id="tattoo-sketch" label={t("frameLabel")} state={frameState} error={error || undefined} input={input} result={result} />
      {variant === "cover-up" ? <CoverSample strings={strings} onFill={fillSample} /> : null}
    </div>
  );
}

/** The cover-up page's own example: two sheets drawn by this page's real simplified mode. */
function CoverSample({ strings, onFill }: { strings: Strings; onFill: (idea: string) => void }) {
  const idea = strings["coverSampleIdea"] ?? "";
  const label = (n: number) => (strings["fallbackSheetLabel"] ?? "").replace("{n}", String(n));
  const [shots, setShots] = useState<string[]>([]);
  useEffect(() => {
    try {
      setShots([1, 2].map((n) => renderFallbackSketch({ idea, style: "botanical", placement: "wrist", variant: n, label: label(n) })));
    } catch { /* canvas unavailable: the sample stays hidden */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!shots.length) return null;
  return (
    <div className="ss-cover-sample" data-shipsite-sample data-cover-sample>
      <h3>{strings["coverSampleTitle"]}</h3>
      <div className="ss-sketch-row">
        {shots.map((src, i) => (
          <figure className="ss-sketch" key={i}>
            <img src={src} alt={`${strings["coverSampleTitle"] ?? ""} — ${label(i + 1)}`} width={512} height={512} loading="lazy" decoding="async" />
            <figcaption className="ss-hint">{label(i + 1)}</figcaption>
          </figure>
        ))}
      </div>
      <p className="ss-hint">{strings["coverSampleCaption"]}</p>
      <button type="button" className="ss-secondary" onClick={() => onFill(idea)}>{strings["coverSampleFill"]}</button>
      <p className="ss-hint ss-note">{strings["coverSampleNote"]}</p>
    </div>
  );
}
