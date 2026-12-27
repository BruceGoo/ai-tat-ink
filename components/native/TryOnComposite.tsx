"use client";

// 上身预览合成：访客挑一张本地照片和一张设计图，浏览器 canvas 里按大小、角度、
// 透明度叠加合成预览，可以拖动改位置，PNG 本地保存。照片和设计图不上传，
// 关闭页面就消失。
import { useEffect, useId, useRef, useState } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type Loaded = { img: HTMLImageElement; url: string; name: string };
type Stage = "idle" | "done" | "error";

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export default function TryOnComposite({ strings, id = "tryon" }: { strings: UiStrings; id?: string }) {
  const t = strings.tryOn;
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [photo, setPhoto] = useState<Loaded | null>(null);
  const [design, setDesign] = useState<Loaded | null>(null);
  const [photoErr, setPhotoErr] = useState(false);
  const [designErr, setDesignErr] = useState(false);
  const [size, setSize] = useState(35);
  const [rotate, setRotate] = useState(0);
  const [opacity, setOpacity] = useState(90);
  const [pos, setPos] = useState({ x: 0.5, y: 0.5 });
  const [stage, setStage] = useState<Stage>("idle");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const ready = Boolean(photo && design);

  async function pickFile(file: File | undefined, which: "photo" | "design"): Promise<void> {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((ok, no) => {
        img.onload = () => ok();
        img.onerror = () => no(new Error("decode"));
        img.src = url;
      });
      if (which === "photo") {
        setPhoto((old) => { if (old) URL.revokeObjectURL(old.url); return { img, url, name: file.name }; });
        setPhotoErr(false);
      } else {
        setDesign((old) => { if (old) URL.revokeObjectURL(old.url); return { img, url, name: file.name }; });
        setDesignErr(false);
      }
    } catch {
      URL.revokeObjectURL(url);
      if (which === "photo") setPhotoErr(true);
      else setDesignErr(true);
    }
  }

  // 合成：照片铺满画布（最长边 1024），设计图按大小/角度/透明度叠在拖放位置上。
  useEffect(() => {
    if (!photo || !design || stage !== "done") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const MAX = 1024;
    const s = Math.min(MAX / photo.img.naturalWidth, MAX / photo.img.naturalHeight, 1);
    const w = Math.max(2, Math.round(photo.img.naturalWidth * s));
    const h = Math.max(2, Math.round(photo.img.naturalHeight * s));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(photo.img, 0, 0, w, h);
    const dw = w * (size / 100);
    const dh = dw * (design.img.naturalHeight / Math.max(1, design.img.naturalWidth));
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.05, opacity / 100));
    ctx.translate(pos.x * w, pos.y * h);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.drawImage(design.img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    setPreviewUrl(canvas.toDataURL("image/png"));
  }, [photo, design, size, rotate, opacity, pos, stage]);

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (stage !== "done") return;
    const c = canvasRef.current;
    if (!c) return;
    c.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>): void {
    const d = dragRef.current;
    const c = canvasRef.current;
    if (!d || !c || d.id !== e.pointerId) return;
    const r = c.getBoundingClientRect();
    setPos({
      x: clamp01(d.origX + (e.clientX - d.startX) / r.width),
      y: clamp01(d.origY + (e.clientY - d.startY) / r.height),
    });
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
  }

  function start() {
    if (!ready) {
      setStage("error");
      (document.getElementById(`${uid}-photo`) as HTMLInputElement | null)?.focus();
      return;
    }
    setStage("done");
  }

  const result =
    stage === "done" && photo && design ? (
      <div className="ss-canvas-box" data-tool-canvas="" data-state="done">
        <canvas
          ref={canvasRef}
          width={1024}
          height={1024}
          className="ss-canvas"
          aria-label={t.toolLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <p className="ss-quiet">{t.dragHint}</p>
        <div className="ss-canvas-actions">
          {previewUrl ? (
            <a className="ss-primary" href={previewUrl} download="tryon-preview.png" data-download>{t.downloadOne}</a>
          ) : null}
        </div>
        <p className="ss-quiet">{t.doneHint}</p>
      </div>
    ) : stage === "error" ? (
      <div className="ss-canvas-box" data-tool-canvas="" data-state="error">
        <p className="ss-error-line">{t.startNotReady}</p>
      </div>
    ) : null;

  const input = (
    <div className="ss-tool-input">
      <Fields>
        <Field label={t.photoLabel} htmlFor={`${uid}-photo`}>
          <input
            id={`${uid}-photo`}
            data-tool-input="photo"
            type="file"
            accept="image/*"
            onChange={(e) => void pickFile(e.target.files?.[0], "photo")}
          />
        </Field>
        <Field label={t.designLabel} htmlFor={`${uid}-design`}>
          <input
            id={`${uid}-design`}
            data-tool-input="design"
            type="file"
            accept="image/*"
            onChange={(e) => void pickFile(e.target.files?.[0], "design")}
          />
        </Field>
      </Fields>
      {photoErr ? <p className="ss-error-line">{t.photoErr}</p> : null}
      {designErr ? <p className="ss-error-line">{t.designErr}</p> : null}
      <Fields columns={3}>
        <Field label={t.sizeLabel} htmlFor={`${uid}-size`} value={`${size}%`}>
          <input id={`${uid}-size`} data-tool-input="size" type="range" min={10} max={80} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </Field>
        <Field label={t.rotateLabel} htmlFor={`${uid}-rotate`} value={`${rotate}°`}>
          <input id={`${uid}-rotate`} data-tool-input="rotate" type="range" min={-180} max={180} value={rotate} onChange={(e) => setRotate(Number(e.target.value))} />
        </Field>
        <Field label={t.opacityLabel} htmlFor={`${uid}-opacity`} value={`${opacity}%`}>
          <input id={`${uid}-opacity`} data-tool-input="opacity" type="range" min={10} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
        </Field>
      </Fields>
      <p className="ss-quiet" style={{ marginTop: 8 }}>{t.changeHint}</p>
      <PrimaryAction type="button" data-tool-primary aria-disabled={!ready} onClick={start}>
        {ready ? t.startReady : t.startNotReady}
      </PrimaryAction>
    </div>
  );

  return (
    <div
      className="ss-tool-root"
      data-tool-root
      data-capability="try-on-composite"
      data-operation="tool-spec"
      data-state={stage === "idle" ? "idle" : stage === "error" ? "error" : "result"}
      data-error={stage === "error" ? "input_missing" : undefined}
      data-task-reason={stage === "error" ? "input_missing" : undefined}
    >
      <ToolFrame id={id} label={t.toolLabel} input={input} result={result} state={stage === "idle" ? "idle" : stage === "error" ? "error" : "result"} error={stage === "error" ? "input_missing" : undefined} />
    </div>
  );
}
