"use client";

// 遮盖构思草图：选部位 + 一句话旧纹身主题，浏览器当场程序绘制 4 张构图线稿
// （走向、建议尺寸、留白、黑灰层次都标在图上），PNG 逐张下载。
// 这是诚实的程序绘制稿：不假装是 AI 成品图，页面文案写明「构思草图，不是最终设计」。
import { useId, useRef, useState } from "react";
import { Field, Fields, PrimaryAction, ToolFrame } from "../Layout";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

const S = 420; // canvas side
type Stage = "idle" | "done" | "error";

function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function silhouette(ctx: CanvasRenderingContext2D, placement: string): void {
  ctx.save();
  ctx.fillStyle = "#F1F3F5";
  ctx.strokeStyle = "#C9CCD1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (placement === "arm") {
    ctx.moveTo(170, 40); ctx.quadraticCurveTo(150, 200, 168, 380);
    ctx.quadraticCurveTo(255, 380, 258, 200); ctx.quadraticCurveTo(255, 60, 170, 40);
  } else if (placement === "calf") {
    ctx.moveTo(175, 60); ctx.quadraticCurveTo(150, 220, 190, 370);
    ctx.quadraticCurveTo(275, 360, 262, 200); ctx.quadraticCurveTo(258, 90, 175, 60);
  } else if (placement === "back") {
    ctx.moveTo(70, 60); ctx.quadraticCurveTo(210, 30, 350, 60);
    ctx.quadraticCurveTo(360, 240, 340, 380); ctx.lineTo(80, 380);
    ctx.quadraticCurveTo(60, 240, 70, 60);
  } else if (placement === "chest") {
    ctx.moveTo(60, 120); ctx.quadraticCurveTo(210, 60, 360, 120);
    ctx.quadraticCurveTo(360, 260, 340, 320); ctx.lineTo(80, 320);
    ctx.quadraticCurveTo(60, 260, 60, 120);
  } else { // wrist
    ctx.moveTo(110, 90); ctx.lineTo(110, 170);
    ctx.quadraticCurveTo(120, 190, 140, 195); ctx.lineTo(300, 195);
    ctx.quadraticCurveTo(320, 190, 318, 160); ctx.lineTo(318, 120);
    ctx.quadraticCurveTo(318, 90, 290, 88); ctx.lineTo(140, 80);
    ctx.quadraticCurveTo(112, 78, 110, 90);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function zoneFor(placement: string): { x: number; y: number; rx: number; ry: number } {
  switch (placement) {
    case "arm": return { x: 213, y: 190, rx: 58, ry: 84 };
    case "calf": return { x: 210, y: 220, rx: 55, ry: 80 };
    case "back": return { x: 210, y: 215, rx: 108, ry: 86 };
    case "chest": return { x: 210, y: 165, rx: 118, ry: 66 };
    default: return { x: 212, y: 135, rx: 92, ry: 42 };
  }
}

function drawMotif(ctx: CanvasRenderingContext2D, v: number, rnd: () => number, z: { x: number; y: number; rx: number; ry: number }): void {
  const INK = "rgba(23,25,29,0.88)";
  const GREY = "#D8DBDF";
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = "round";
  if (v === 0) {
    // 缠绕束带：三条沿部位走向的曲线带，正好压过旧图区域
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * (z.rx * 0.7) + (rnd() * 14 - 7);
      ctx.lineWidth = 8 + rnd() * 5;
      ctx.beginPath();
      ctx.moveTo(z.x + off - 120, z.y - 110);
      ctx.bezierCurveTo(z.x + off - 20, z.y - 20, z.x + off + 30, z.y + 30, z.x + off + 110, z.y + 120);
      ctx.stroke();
    }
  } else if (v === 1) {
    // 放射花瓣：以旧图为中心的环状花瓣，逐片盖住
    const petals = 9;
    for (let k = 0; k < petals; k++) {
      const a = (k / petals) * Math.PI * 2;
      const px = z.x + Math.cos(a) * z.rx * 0.9;
      const py = z.y + Math.sin(a) * z.ry * 0.9;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 14 + rnd() * 8, 30 + rnd() * 12, 0, 0, Math.PI * 2);
      if (k % 2 === 0) { ctx.fillStyle = GREY; ctx.fill(); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(z.x, z.y, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (v === 2) {
    // 竖向藤蔓：一根主线穿区而过，叶片左右交错
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(z.x - 10, z.y - 130);
    ctx.bezierCurveTo(z.x + 30, z.y - 40, z.x - 30, z.y + 40, z.x + 10, z.y + 140);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const tt = 0.12 + k * 0.1;
      const mx = z.x - 10 + (z.x + 10 - (z.x - 10)) * tt + (k % 2 === 0 ? -28 : 28);
      const my = z.y - 130 + 270 * tt;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(mx, my, 9 + rnd() * 4, 20 + rnd() * 8, k % 2 === 0 ? -0.6 : 0.6, 0, Math.PI * 2);
      if (k % 3 === 0) { ctx.fillStyle = GREY; ctx.fill(); }
      ctx.stroke();
    }
  } else {
    // 几何曼陀罗：同心弧 + 辐条 + 点环，四分之一露出部位边缘
    ctx.lineWidth = 4;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(z.x, z.y, 18 * r + 8, -Math.PI * 0.15, Math.PI * 1.05);
      ctx.stroke();
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 1.2 - Math.PI * 0.15;
      ctx.beginPath();
      ctx.moveTo(z.x, z.y);
      ctx.lineTo(z.x + Math.cos(a) * 66, z.y + Math.sin(a) * 66);
      ctx.stroke();
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(z.x + Math.cos(a) * 78, z.y + Math.sin(a) * 78, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSketch(theme: string, placement: string, v: number, ann: { size: (n: number) => string; flow: string; space: string; grey: string }): string {
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const rnd = mulberry(hash32(`${placement}|${theme}|${v}`));
  const z = zoneFor(placement);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, S, S);
  silhouette(ctx, placement);
  // 旧图区域：虚线椭圆 + 标注
  ctx.save();
  ctx.strokeStyle = "#52565E";
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#52565E";
  ctx.font = "12px 'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";
  ctx.fillText("旧图位置", z.x - 26, z.y - z.ry - 8);
  drawMotif(ctx, v, rnd, z);
  // 标注：建议尺寸 / 线条走向 / 留白 / 黑灰层次
  ctx.fillStyle = "#17191D";
  ctx.font = "13px 'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";
  ctx.fillText(ann.size([12, 15, 18, 22][v]), 14, 24);
  // 线条走向：小箭头 + 文字
  ctx.strokeStyle = "#17191D";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, S - 26); ctx.lineTo(56, S - 26);
  ctx.moveTo(56, S - 26); ctx.lineTo(48, S - 30);
  ctx.moveTo(56, S - 26); ctx.lineTo(48, S - 22);
  ctx.stroke();
  ctx.fillText(ann.flow, 62, S - 22);
  // 留白：浅色圆角块
  ctx.fillStyle = "#EDEFF2";
  ctx.beginPath();
  ctx.roundRect(S - 74, 14, 60, 26, 6);
  ctx.fill();
  ctx.fillStyle = "#52565E";
  ctx.font = "12px 'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif";
  ctx.fillText(ann.space, S - 66, 31);
  // 黑灰层次：由深到浅的小色条
  const grad = ctx.createLinearGradient(S - 96, 0, S - 24, 0);
  grad.addColorStop(0, "#17191D");
  grad.addColorStop(1, "#C9CCD1");
  ctx.fillStyle = grad;
  ctx.fillRect(S - 96, S - 34, 72, 10);
  ctx.fillStyle = "#52565E";
  ctx.fillText(ann.grey, S - 96, S - 40);
  return canvas.toDataURL("image/png");
}

export default function CoverUpSketch({ strings, id = "cover-up" }: { strings: UiStrings; id?: string }) {
  const t = strings.cover;
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const themeRef = useRef<HTMLInputElement | null>(null);
  const [placement, setPlacement] = useState("arm");
  const [theme, setTheme] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [sketches, setSketches] = useState<string[]>([]);
  const ready = theme.trim().length > 0;
  const ann = {
    size: (n: number) => formatMessage(t.annSize, { n }),
    flow: t.annFlow,
    space: t.annSpace,
    grey: t.annGrey,
  };

  function start() {
    if (!ready) {
      setStage("error");
      themeRef.current?.focus();
      return;
    }
    try {
      const urls = [0, 1, 2, 3].map((v) => drawSketch(theme.trim(), placement, v, ann));
      if (urls.some((u) => !u)) throw new Error("draw");
      setSketches(urls);
      setStage("done");
    } catch {
      setStage("error");
    }
  }

  const result =
    stage === "idle" ? null : stage === "error" ? (
      <div className="ss-sketches" data-sketch-grid="" data-state="error">
        <p className="ss-error-line" style={{ gridColumn: "1 / -1" }}>{ready ? t.failed : t.startNotReady}</p>
      </div>
    ) : (
      <div>
        <div className="ss-sketches" data-sketch-grid="" data-state="done">
          {sketches.map((url, i) => (
            <figure className="ss-sketch" data-design="" key={`${placement}-${theme}-${i}`}>
              <img src={url} alt={formatMessage(t.sketchAlt, { n: i + 1, placement: strings.design.placements[placement as keyof typeof strings.design.placements] ?? placement })} width={420} height={420} loading="lazy" decoding="async" />
              <figcaption>
                <a className="ss-dl" href={url} download={`cover-sketch-${i + 1}.png`}>{t.downloadOne}</a>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="ss-quiet" style={{ marginTop: 8 }}>{t.doneHint}</p>
      </div>
    );

  const input = (
    <div className="ss-tool-input">
      <Fields>
        <Field label={t.cpLabel} htmlFor={`${uid}-cp`}>
          <select id={`${uid}-cp`} data-tool-input="cp" value={placement} onChange={(e) => setPlacement(e.target.value)}>
            {Object.entries(strings.design.placements).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label={t.themeLabel} htmlFor={`${uid}-theme`}>
          <input
            id={`${uid}-theme`}
            data-tool-input="old-theme"
            type="text"
            ref={themeRef}
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder={t.themePlaceholder}
          />
        </Field>
      </Fields>
      <PrimaryAction type="button" data-tool-primary aria-disabled={!ready} onClick={start}>
        {ready ? t.startReady : t.startNotReady}
      </PrimaryAction>
    </div>
  );

  return (
    <div
      className="ss-tool-root"
      data-tool-root
      data-capability="cover-up-sketches" data-operation="tool-spec" data-state={stage === "idle" ? "idle" : stage === "error" ? "error" : "result"}
      data-error={stage === "error" ? "draw_failed" : undefined}
      data-task-reason={stage === "error" ? (ready ? "draw_failed" : "theme_required") : undefined}
    >
      <ToolFrame id={id} label={t.toolLabel} input={input} result={result} state={stage === "idle" ? "idle" : stage === "error" ? "error" : "result"} error={stage === "error" ? "draw_failed" : undefined} />
    </div>
  );
}
