// Simplified mode: a pure Canvas 2D line-art renderer for browsers without a
// WebGPU adapter (Safari, phones, the QA browser). No model, no network, under
// a second. The same idea, style, placement and variant always give the same
// sheet, so the four sheets are stable across a redo.
export type FallbackInput = {
  idea: string;
  style: string;
  placement: string;
  variant: number; // 1..4
  label: string;
};

type Rng = () => number;

/** Seeded PRNG (mulberry32 over a FNV-1a hash of the input). */
function seeded(text: string): Rng {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOTIFS: [RegExp, string][] = [
  [/rose|玫瑰|蔷薇/, "rose"], [/lily|百合/, "lily"], [/花|flower|blossom|牡丹|peony|莲|lotus|樱/, "flower"],
  [/叶|leaf|leaves|叶/, "leaf"], [/燕子|swallow|bird|鸟|雀|鹤|crow|raven/, "bird"],
  [/狗|dog|猫|cat|狼|wolf|fox|狐|虎|lion|狮|鹿|deer|兔|rabbit/, "animal"],
  [/heart|心/, "heart"], [/star|星/, "star"], [/moon|月/, "moon"], [/sun|日|太阳/, "sun"],
  [/anchor|锚/, "anchor"], [/feather|羽/, "feather"], [/dragon|龙/, "dragon"], [/snake|serpent|蛇/, "snake"],
  [/butterfly|蝶/, "butterfly"], [/skull|骷髅/, "skull"], [/wave|浪|海/, "wave"],
  [/eye|眼/, "eye"], [/key|钥匙/, "key"], [/crown|冠|王/, "crown"], [/tree|树/, "tree"],
  [/dag|dagger|剑|刀|匕/, "dagger"], [/compass|罗盘/, "compass"], [/cross|十/, "cross"],
  [/虎|tiger|lion|狮/, "animal"], [/fish|鱼|鲤/, "fish"], [/mountain|山/, "mountain"],
];

export function motifFor(idea: string): string {
  const s = idea.toLowerCase();
  for (const [re, m] of MOTIFS) if (re.test(s)) return m;
  return "ornament";
}

type Ctx = CanvasRenderingContext2D;

export function renderFallbackSketch(input: FallbackInput): string {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");
  const rng = seeded(`${input.idea.trim().toLowerCase()}|${input.style}|${input.placement}|${input.variant}`);
  const motif = motifFor(input.idea);

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Variant geometry: 1 plain, 2 symmetrical, 3 small compact, 4 flowing vertical.
  const cx = 256, cy = input.variant === 4 ? 256 : input.variant === 3 ? 236 : 244;
  const scale = input.variant === 3 ? 0.62 : input.variant === 4 ? 0.9 : 1;
  const mirror = input.variant === 2;

  // Style vocabulary.
  const st = input.style;
  const width = st === "ink" ? 1.4 : st === "minimal" ? 2.2 : st === "watercolor" ? 1.6 : st === "old-school" || st === "neo-traditional" ? 5 : 3;
  const grey = st === "watercolor" ? "#8a8f96" : st === "ink" || st === "minimal" ? "#1a1a1a" : "#111";
  const fillBlack = st === "old-school" || st === "neo-traditional";

  const line = (w = width, color = grey) => { ctx.strokeStyle = color; ctx.lineWidth = w; };
  const poly = (pts: number[][], close = true) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
  };
  const P = (x: number, y: number): [number, number] => [cx + (x - 256) * scale, cy + (y - 256) * scale];

  // Soft grey washes for watercolor; light grey shading for black-grey.
  if (st === "watercolor") {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = `rgba(120,130,150,${0.10 + rng() * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(cx + (rng() - 0.5) * 220 * scale, cy + (rng() - 0.5) * 260 * scale, 60 + rng() * 60, 40 + rng() * 70, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (st === "geometric") {
    // guide circles
    line(1, "#999");
    ctx.beginPath(); ctx.arc(cx, cy, 150 * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 100 * scale, 0, Math.PI * 2); ctx.stroke();
  }

  const blob = (x: number, y: number, r: number, n = 7, wob = 0.35) => {
    ctx.beginPath();
    for (let i = 0; i <= n * 4; i++) {
      const a = (i / (n * 4)) * Math.PI * 2;
      const rr = r * (1 + Math.sin(a * n + rng() * 0.2) * wob * 0.3 + (rng() - 0.5) * wob * 0.2);
      const [px, py] = P(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  const petal = (x: number, y: number, r: number, a: number, len = 1.9) => {
    ctx.beginPath();
    const [p0, p1] = P(x, y);
    ctx.moveTo(p0, p1);
    const steps = 16;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const [px, py] = P(x + Math.cos(a) * r * len * t + Math.cos(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55, y + Math.sin(a) * r * len * t + Math.sin(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55);
      ctx.lineTo(px, py);
    }
    for (let s = steps; s >= 0; s--) {
      const t = s / steps;
      const [px, py] = P(x + Math.cos(a) * r * len * t - Math.cos(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55, y + Math.sin(a) * r * len * t - Math.sin(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  const curve = (pts: number[][]) => {
    ctx.beginPath();
    const [x0, y0] = P(pts[0][0], pts[0][1]);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, ay] = P(pts[i][0], pts[i][1]);
      const [bx, by] = P(pts[i + 1][0], pts[i + 1][1]);
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    const [lx, ly] = P(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.lineTo(lx, ly);
    ctx.stroke();
  };
  const leaf = (x: number, y: number, r: number, a: number, fill = false) => {
    petal(x, y, r, a, 2.2);
    if (fillBlack && fill) { ctx.fillStyle = "#111"; ctx.fill(); }
    ctx.stroke();
  };
  const spiral = (x: number, y: number, r: number, turns = 2.5) => {
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * Math.PI * 2 * turns;
      const [px, py] = P(x + Math.cos(a) * r * t, y + Math.sin(a) * r * t);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
  };
  const dotted = (n: number, spread: number) => {
    if (st !== "neo-traditional") return;
    ctx.fillStyle = "#111";
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = (0.55 + rng() * 0.45) * spread;
      const [px, py] = P(256 + Math.cos(a) * d, 250 + Math.sin(a) * d * 1.15);
      ctx.beginPath(); ctx.arc(px, py, 1.6 + rng() * 1.4, 0, Math.PI * 2); ctx.fill();
    }
  };

  line();
  const motifDraw = (flip: boolean) => {
    const m = flip ? (x: number) => 512 - x : (x: number) => x;
    const F = (x: number, y: number): [number, number] => P(m(x), y);
    const stroke = (pts: number[][]) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => { const [px, py] = F(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.stroke();
    };
    const symPetal = (x: number, y: number, r: number, a: number, fill = false, len = 1.9) => {
      ctx.beginPath();
      const sx = m(x);
      const dir = flip ? -1 : 1;
      const [p0, p1] = P(sx, y);
      ctx.moveTo(p0, p1);
      const steps = 14;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const [px, py] = P(sx + dir * (Math.cos(a) * r * len * t + Math.cos(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55), y + Math.sin(a) * r * len * t + Math.sin(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55);
        ctx.lineTo(px, py);
      }
      for (let s = steps; s >= 0; s--) {
        const t = s / steps;
        const [px, py] = P(sx + dir * (Math.cos(a) * r * len * t - Math.cos(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55), y + Math.sin(a) * r * len * t - Math.sin(a + Math.PI / 2) * Math.sin(t * Math.PI) * r * 0.55);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (fillBlack && fill) { ctx.fillStyle = "#111"; ctx.fill(); }
      ctx.stroke();
    };
    switch (motif) {
      case "rose": case "flower": case "lily": {
        const n = motif === "lily" ? 6 : 5 + Math.floor(rng() * 3);
        for (let i = 0; i < n; i++) symPetal(256, 300, 34 + rng() * 8, (i / n) * Math.PI * 2 + 0.3, i % 3 === 0);
        if (motif === "rose") { line(width * 0.7); const [sx, sy] = F(256, 268); ctx.beginPath(); ctx.arc(sx, sy, 40 * scale, 0, Math.PI * 1.7); ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, 22 * scale, 0.2, Math.PI * 1.5); ctx.stroke(); }
        else { line(width * 0.7); const [sx, sy] = F(256, 268); ctx.beginPath(); ctx.arc(sx, sy, 10 * scale, 0, Math.PI * 2); ctx.stroke(); for (let i = 0; i < 5; i++) { const a = rng() * Math.PI * 2; const [ex, ey] = P(sx + Math.cos(a) * 24 * scale, sy + Math.sin(a) * 24 * scale); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); } }
        break;
      }
      case "leaf": case "tree": case "mountain": case "botanical": {
        const baseX = m(256), baseY = 340;
        const [tx, ty] = P(baseX, 180);
        const [bx, by] = P(baseX, baseY);
        line(); ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(tx + (rng() - 0.5) * 40, (ty + by) / 2, tx, ty); ctx.stroke();
        const n = motif === "tree" ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const y = 200 + (i / n) * 130;
          const side = i % 2 ? 1 : -1;
          symPetal(baseX, y, 26, side > 0 ? -0.6 : Math.PI + 0.6, i === 1, 2.0);
        }
        if (motif === "mountain") { stroke([[170, 330], [230, 220], [270, 290], [310, 210], [370, 330]]); }
        break;
      }
      case "bird": case "butterfly": {
        if (motif === "butterfly") { symPetal(256, 250, 40, -1.1, true, 1.8); symPetal(256, 250, 34, -2.1, true, 1.8); symPetal(256, 300, 26, -0.9, false, 1.5); symPetal(256, 300, 22, -2.3, false, 1.5); }
        else {
          // swallow: forked body, swept wing
          ctx.beginPath();
          const p0 = F(150, 290), p1 = F(230, 190), p2 = F(270, 230), p3 = F(330, 180), p4 = F(300, 270), p5 = F(256, 250), p6 = F(200, 320);
          ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); ctx.quadraticCurveTo(p3[0], p3[1], p4[0], p4[1]); ctx.quadraticCurveTo(p5[0], p5[1], p6[0], p6[1]); ctx.stroke();
          stroke([[256, 250], [256, 330]]); stroke([[256, 330], [230, 360]]); stroke([[256, 330], [282, 360]]);
        }
        break;
      }
      case "animal": {
        // simple sitting dog/cat head and shoulders
        line(); const [hx, hy] = F(256, 250);
        ctx.beginPath(); ctx.ellipse(hx, hy, 70 * scale, 62 * scale, 0, 0, Math.PI * 2); ctx.stroke();
        // ears
        stroke([[200, 205], [190, 140], [240, 190]]); stroke([[312, 205], [322, 140], [272, 190]]);
        if (fillBlack) { ctx.beginPath(); poly([[200, 205], [190, 140], [240, 190]].map(([x, y]) => F(x, y))); ctx.fill(); ctx.beginPath(); poly([[312, 205], [322, 140], [272, 190]].map(([x, y]) => F(x, y))); ctx.fill(); }
        ctx.beginPath(); ctx.arc(hx - 22 * scale, hy - 8 * scale, 4, 0, Math.PI * 2); ctx.fillStyle = "#111"; ctx.fill();
        ctx.beginPath(); ctx.arc(hx + 22 * scale, hy - 8 * scale, 4, 0, Math.PI * 2); ctx.fill();
        const [nx, ny] = F(256, 262); ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx - 6 * scale, ny + 12 * scale); ctx.lineTo(nx + 6 * scale, ny + 12 * scale); ctx.closePath(); ctx.stroke();
        // shoulders
        ctx.beginPath(); ctx.moveTo(hx - 90 * scale, 360); ctx.quadraticCurveTo(hx, 290, hx + 90 * scale, 360); ctx.stroke();
        break;
      }
      case "heart": {
        ctx.beginPath();
        const [a, b] = F(256, 340), [c, d] = F(140, 230), [e, f] = F(256, 170), [g, h] = F(372, 230);
        ctx.moveTo(a, b); ctx.bezierCurveTo(c - 50 * scale, b - 40 * scale, c, d + 20 * scale, c, d); ctx.bezierCurveTo(c, d - 70 * scale, e, d - 70 * scale, e, f); ctx.bezierCurveTo(e, d - 70 * scale, g, d - 70 * scale, g, d); ctx.bezierCurveTo(g, d + 20 * scale, g + 50 * scale, b - 40 * scale, a, b);
        if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); }
        ctx.stroke();
        if (st === "ink" || st === "minimal") { line(width * 0.6); const [x1, y1] = F(256, 275); ctx.beginPath(); ctx.arc(x1, y1, 30 * scale, 0.4, Math.PI * 1.4); ctx.stroke(); }
        break;
      }
      case "star": {
        const pts: number[][] = [];
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const r = i % 2 ? 55 : 120; pts.push([256 + Math.cos(a) * r, 250 + Math.sin(a) * r]); }
        ctx.beginPath(); poly(pts.map(([x, y]) => F(x, y))); if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); } ctx.stroke();
        break;
      }
      case "moon": {
        ctx.beginPath(); const [mx, my] = F(256, 250); ctx.arc(mx, my, 120 * scale, Math.PI * 0.25, Math.PI * 1.75); ctx.arc(mx + 70 * scale, my, 100 * scale, Math.PI * 1.6, Math.PI * 0.4, true); ctx.closePath();
        if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); } ctx.stroke();
        break;
      }
      case "sun": {
        const [sx, sy] = F(256, 250); ctx.beginPath(); ctx.arc(sx, sy, 60 * scale, 0, Math.PI * 2); ctx.stroke();
        if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); }
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 75 * scale, sy + Math.sin(a) * 75 * scale); ctx.lineTo(sx + Math.cos(a) * (i % 2 ? 100 : 118) * scale, sy + Math.sin(a) * (i % 2 ? 100 : 118) * scale); ctx.stroke(); }
        break;
      }
      case "anchor": {
        stroke([[256, 160], [256, 340]]); stroke([[200, 210], [312, 210]]);
        const [ax, ay] = F(256, 180); ctx.beginPath(); ctx.arc(ax, ay, 20 * scale, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); const [bx, by] = F(256, 340); ctx.arc(bx, by - 60 * scale, 100 * scale, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        stroke([[160, 300], [140, 270]]); stroke([[352, 300], [372, 270]]);
        break;
      }
      case "feather": {
        ctx.beginPath(); const [fx, fy] = F(256, 350); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx - 60 * scale, fy - 180 * scale, ...F(300, 140)); ctx.quadraticCurveTo(fx + 90 * scale, fy - 150 * scale, fx, fy); ctx.stroke();
        for (let i = 1; i < 9; i++) { const t = i / 9; stroke([[256 + 10 * t, 350 - 210 * t], [256 - 50 * t + 10, 350 - 210 * t - 20 * t]]); }
        break;
      }
      case "dragon": case "snake": {
        const pts: number[][] = [];
        for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([256 + Math.sin(t * Math.PI * (motif === "dragon" ? 3 : 2.5) + 0.5) * 80, 150 + t * 220]); }
        line(width * 1.3); stroke(pts);
        const [hx2, hy2] = F(pts[pts.length - 1][0], pts[pts.length - 1][1]); ctx.beginPath(); ctx.ellipse(hx2, hy2, 26 * scale, 18 * scale, 0.4, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(hx2 + 8 * scale, hy2 - 4 * scale, 3, 0, Math.PI * 2); ctx.fill();
        if (motif === "dragon") { stroke([[hx2 - 10, hy2 - 16], [hx2 - 20, hy2 - 40]]); stroke([[hx2 + 8, hy2 - 14], [hx2 + 2, hy2 - 40]]); }
        break;
      }
      case "skull": {
        const [kx, ky] = F(256, 240); ctx.beginPath(); ctx.arc(kx, ky, 95 * scale, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(kx + 55 * scale, ky + 90 * scale); ctx.lineTo(kx - 55 * scale, ky + 90 * scale); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#111"; ctx.beginPath(); ctx.ellipse(kx - 36 * scale, ky - 10 * scale, 22 * scale, 26 * scale, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(kx + 36 * scale, ky - 10 * scale, 22 * scale, 26 * scale, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(kx, ky + 20 * scale); ctx.lineTo(kx - 10 * scale, ky + 45 * scale); ctx.lineTo(kx + 10 * scale, ky + 45 * scale); ctx.closePath(); ctx.fill();
        for (let i = -2; i <= 2; i++) stroke([[kx + i * 18 * scale, ky + 60 * scale], [kx + i * 18 * scale, ky + 88 * scale]]);
        break;
      }
      case "wave": {
        for (let i = 0; i < 4; i++) { ctx.beginPath(); const y = 200 + i * 45; for (let x = 130; x <= 382; x += 6) { const yy = y + Math.sin((x / 40) + i) * 14; const [px, py] = F(x, yy); x === 130 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke(); }
        break;
      }
      case "eye": {
        ctx.beginPath(); const [ex, ey] = F(256, 250); ctx.moveTo(ex - 120 * scale, ey); ctx.quadraticCurveTo(ex, ey - 110 * scale, ex + 120 * scale, ey); ctx.quadraticCurveTo(ex, ey + 110 * scale, ex - 120 * scale, ey); ctx.stroke();
        ctx.beginPath(); ctx.arc(ex, ey, 45 * scale, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(ex, ey, 22 * scale, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 6; i++) { const a = Math.PI + 0.4 + (i / 5) * (Math.PI - 0.8); stroke([[ex + Math.cos(a) * 125 * scale, ey + Math.sin(a) * 95 * scale], [ex + Math.cos(a) * 150 * scale, ey + Math.sin(a) * 120 * scale]]); }
        break;
      }
      case "key": {
        const [kx, ky] = F(256, 190); ctx.beginPath(); ctx.arc(kx, ky, 45 * scale, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(kx, ky, 22 * scale, 0, Math.PI * 2); ctx.stroke();
        stroke([[256, 235], [256, 350]]); stroke([[256, 350], [300, 350]]); stroke([[256, 325], [285, 325]]);
        break;
      }
      case "crown": {
        stroke([[160, 330], [150, 200], [210, 260], [256, 170], [302, 260], [362, 200], [352, 330], [160, 330]]);
        const [cx1, cy1] = F(256, 295); ctx.beginPath(); ctx.arc(cx1, cy1, 8, 0, Math.PI * 2); if (fillBlack) { ctx.fill(); } ctx.stroke();
        break;
      }
      case "dagger": {
        ctx.beginPath(); const [dx, dy] = F(256, 150); ctx.moveTo(dx, dy); ctx.lineTo(dx + 28 * scale, dy + 50 * scale); ctx.lineTo(dx + 10 * scale, dy + 200 * scale); ctx.lineTo(dx - 10 * scale, dy + 200 * scale); ctx.lineTo(dx - 28 * scale, dy + 50 * scale); ctx.closePath(); if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); } ctx.stroke();
        stroke([[190, 350], [322, 350]]); stroke([[256, 350], [256, 400]]);
        break;
      }
      case "compass": {
        const [px0, py0] = F(256, 250); ctx.beginPath(); ctx.arc(px0, py0, 120 * scale, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(px0, py0, 95 * scale, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px0, py0 - 105 * scale); ctx.lineTo(px0 + 22 * scale, py0); ctx.lineTo(px0, py0 + 105 * scale); ctx.lineTo(px0 - 22 * scale, py0); ctx.closePath(); if (fillBlack) { ctx.fillStyle = "#111"; ctx.fill(); } ctx.stroke();
        break;
      }
      case "cross": {
        stroke([[256, 140], [256, 360]]); stroke([[180, 220], [332, 220]]);
        break;
      }
      case "fish": {
        ctx.beginPath(); const [fx2, fy2] = F(256, 250); ctx.ellipse(fx2, fy2, 110 * scale, 60 * scale, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(fx2 + 70 * scale, fy2 - 10 * scale, 5, 0, Math.PI * 2); ctx.fill();
        stroke([[146, 250], [100, 210], [100, 290], [146, 250]]);
        for (let i = 0; i < 4; i++) { const [sx3, sy3] = F(200 + i * 30, 250); ctx.beginPath(); ctx.arc(sx3, sy3, 28 * scale, -0.8, 0.8); ctx.stroke(); }
        break;
      }
      default: {
        // generic ornament: a rosette of curves around a spiral
        for (let i = 0; i < 6; i++) symPetal(256, 250, 40, (i / 6) * Math.PI * 2 + 0.2, i % 2 === 0, 2.2);
        line(width * 0.7); const [sx4, sy4] = F(256, 250); ctx.beginPath(); ctx.arc(sx4, sy4, 18 * scale, 0, Math.PI * 2); ctx.stroke();
      }
    }
  };

  motifDraw(false);
  if (mirror) motifDraw(true);
  if (st === "geometric") {
    // extra polygons and segments
    const n = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const sides = 3 + Math.floor(rng() * 4);
      const r = 40 + rng() * 60, a0 = rng() * Math.PI * 2;
      const ox = cx + (rng() - 0.5) * 180, oy = cy + (rng() - 0.5) * 200;
      ctx.beginPath();
      for (let k = 0; k <= sides; k++) { const a = a0 + (k / sides) * Math.PI * 2; const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
    }
    line(1, "#777");
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + (rng() - 0.5) * 260, cy + (rng() - 0.5) * 300); ctx.lineTo(cx + (rng() - 0.5) * 260, cy + (rng() - 0.5) * 300); ctx.stroke(); }
  }
  if (st === "black-grey") {
    // grey shading: hatching at lower-left
    line(0.8, "#9a9ea6");
    for (let i = 0; i < 14; i++) { const x = cx - 120 * scale + i * 9, y0 = cy + (rng() * 40), y1 = y0 + 60 + rng() * 50; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 10, y1); ctx.stroke(); }
  }
  if (st === "minimal") {
    // few strokes only: already simple; add one underline
    line(width); ctx.beginPath(); ctx.moveTo(cx - 60 * scale, cy + 150 * scale); ctx.lineTo(cx + 60 * scale, cy + 150 * scale); ctx.stroke();
  }
  dotted(22, 170);
  if (st === "ink" || st === "botanical") {
    // small decorative dots at the base
    ctx.fillStyle = grey; for (let i = 0; i < 3; i++) { const [dx2, dy2] = P(220 + i * 36, 400 + (rng() - 0.5) * 10); ctx.beginPath(); ctx.arc(dx2, dy2, 2, 0, Math.PI * 2); ctx.fill(); }
  }

  // Frame and the small grey label in the bottom-right corner.
  line(1, "#d0d3d8");
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.fillStyle = "#8a8f96";
  ctx.font = "14px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(input.label.slice(0, 40), size - 34, size - 34);
  return c.toDataURL("image/png");
}
