"use client";

// 花体字与文字纹身 (huatizi-lettering): a phrase in a script font, previewed in the browser and
// exported as a transparent PNG. Everything runs on the visitor's device, instantly: the canvas
// is drawn here, nothing is uploaded, nothing is stored.
import { useId, useEffect, useRef, useState, type FormEvent } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import { formatMessage } from "@/lib/ui-strings";

type Strings = Record<string, string>;

const FONTS = [
  { id: "brush", key: "letteringFontBrush", stack: '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive' },
  { id: "lucida", key: "letteringFontLucida", stack: '"Lucida Handwriting", "Lucida Calligraphy", cursive' },
  { id: "serif", key: "letteringFontSerif", stack: 'Georgia, "Times New Roman", "Songti SC", SimSun, serif' },
  { id: "system", key: "letteringFontSystem", stack: '"Segoe Script", "Xingkai SC", "STXingkai", "Kaiti SC", cursive' },
] as const;

/** Per-character layout so the letter spacing is honoured in every browser, CJK and Latin alike. */
function drawPhrase(canvas: HTMLCanvasElement, phrase: string, stack: string, size: number, spacing: number, transparent: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pad = Math.round(size * 0.5) + 12;
  ctx.font = `${size}px ${stack}`;
  const chars = Array.from(phrase);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const width = Math.ceil(widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1) + pad * 2);
  const height = Math.ceil(size * 1.7 + pad * 2);
  canvas.width = width;
  canvas.height = height;
  ctx.font = `${size}px ${stack}`; // resizing a canvas resets its state
  if (!transparent) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = "#17191D";
  ctx.textBaseline = "middle";
  let x = pad;
  const y = height / 2;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i] + spacing;
  });
}

const safeName = (phrase: string) =>
  phrase.replace(/[^0-9A-Za-z\u3400-\u9fff]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "huatizi";

export default function HuatiziLettering({ strings }: { strings: Strings }) {
  const t = (k: string) => strings[k];
  const id = useId();
  const [phrase, setPhrase] = useState<string>("");
  const [font, setFont] = useState<string>("serif");
  const [size, setSize] = useState("64");
  const [spacing, setSpacing] = useState("0");
  const [stage, setStage] = useState<"idle" | "working" | "success" | "error">("idle");
  const [fieldError, setFieldError] = useState("");
  const [rendered, setRendered] = useState<{ phrase: string; stack: string; size: number; spacing: number } | null>(null);
  const [saved, setSaved] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timer = useRef(0);

  useEffect(() => {
    try {
      const kept = localStorage.getItem("huatizi-phrase");
      if (kept) setPhrase(kept);
    } catch { /* private mode: nothing kept */ }
  }, []);
  useEffect(() => {
    try { if (phrase) localStorage.setItem("huatizi-phrase", phrase); } catch { /* not kept */ }
  }, [phrase]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!rendered || !canvasRef.current) return;
    drawPhrase(canvasRef.current, rendered.phrase, rendered.stack, rendered.size, rendered.spacing, false);
  }, [rendered]);

  function run(e: FormEvent) {
    e.preventDefault();
    if (!phrase.trim()) {
      setFieldError(t("needPhraseError"));
      setStage("error");
      requestAnimationFrame(() => document.getElementById(`${id}-phrase`)?.focus());
      return;
    }
    setFieldError("");
    setStage("working");
    const stack = FONTS.find((f) => f.id === font)?.stack ?? FONTS[2].stack;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setRendered({
        phrase: phrase.trim().slice(0, 60),
        stack,
        size: Math.min(200, Math.max(24, Number(size) || 64)),
        spacing: Math.min(100, Math.max(-20, Number(spacing) || 0)),
      });
      setStage("success");
    }, 90);
  }

  function exportPng() {
    if (!rendered) return;
    const canvas = document.createElement("canvas");
    drawPhrase(canvas, rendered.phrase, rendered.stack, rendered.size, rendered.spacing, true);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const name = `huatizi-${safeName(rendered.phrase)}.png`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setSaved(name);
    }, "image/png");
  }

  const result = rendered ? (
    <div className="ss-lettering" data-tool-output data-lettering-result>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={formatMessage(t("letteringAlt"), { phrase: rendered.phrase })}
        className="ss-lettering-canvas"
      />
      <p className="ss-hint">{t("letteringDoneHint")}</p>
      <div className="ss-row">
        <button type="button" className="ss-secondary" data-shipsite-export="lettering" onClick={exportPng}>
          {t("exportPng")}
        </button>
      </div>
      {saved ? <p className="ss-hint" role="status">{formatMessage(t("exportedHint"), { name: saved })}</p> : null}
    </div>
  ) : null;

  const input = (
    <form onSubmit={run} noValidate className="ss-stack">
      <Field label={t("phraseLabel")} htmlFor={`${id}-phrase`}>
        <input
          id={`${id}-phrase`}
          name="phrase"
          data-tool-input="phrase"
          type="text"
          aria-required="true"
          aria-describedby={phrase.trim().length > 60 ? `${id}-phrase-note` : undefined}
          value={phrase}
          placeholder={t("phrasePlaceholder")}
          onChange={(e) => { setPhrase(e.target.value); setFieldError(""); }}
        />
        {fieldError ? <p className="ss-field-error" role="alert">{fieldError}</p> : null}
        {phrase.trim().length > 60 ? <p className="ss-hint" id={`${id}-phrase-note`}>{t("phraseTrimNote")}</p> : null}
      </Field>
      <button type="button" className="ss-textlink" onClick={() => { setPhrase(t("samplePhrase")); setFieldError(""); }}>{t("fillSampleLabel")}</button>
      <Field label={t("fontLabel")} htmlFor={`${id}-font`}>
        <select id={`${id}-font`} name="font" data-tool-input="font" value={font} onChange={(e) => setFont(e.target.value)}>
          {FONTS.map((f) => (
            <option key={f.id} value={f.id}>{t(f.key)}</option>
          ))}
        </select>
      </Field>
      <Fields columns={2}>
        <Field label={t("sizeLabel")} htmlFor={`${id}-size`}>
          <input id={`${id}-size`} name="size" data-tool-input="size" type="number" min={24} max={200} step={1} value={size} onChange={(e) => setSize(e.target.value)} />
        </Field>
        <Field label={t("spacingLabel")} htmlFor={`${id}-spacing`}>
          <input id={`${id}-spacing`} name="spacing" type="number" data-tool-input="spacing" min={-20} max={100} step={1} value={spacing} onChange={(e) => setSpacing(e.target.value)} />
        </Field>
      </Fields>
      <PrimaryAction
        type="submit"
        data-tool-primary
        aria-disabled={phrase.trim() ? undefined : true}
        className={phrase.trim() ? undefined : "ss-not-ready"}
      >
        {phrase.trim() ? t("letteringStart") : t("letteringNotReady")}
      </PrimaryAction>
    </form>
  );

  const rootState = stage === "success" ? "success" : stage;

  return (
    <div
      className="ss-tool-root"
      data-tool-root
      data-capability="huatizi-lettering"
      data-operation="huatizi-lettering"
      data-engine="canvas"
      data-mode="lettering"
      data-state={rootState}
      data-task-reason={stage === "error" ? "empty_phrase" : undefined}
    >
      <ToolFrame
        id="huatizi-lettering"
        label={t("letteringFrameLabel")}
        input={input}
        result={result}
        state={stage}
        error={stage === "error" ? "empty_phrase" : undefined}
      />
    </div>
  );
}
