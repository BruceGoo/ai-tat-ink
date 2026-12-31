// AI 纹身生成 参考 Tat Ink: /styles/ style swatches. The page promises "每种长什么样";
// these are that promise drawn in code: one motif (a mountain, a moon, a wave) rendered
// the way each style renders it — thin single line for 简约线条, grey shading for 黑灰
// 写实, flat colour blocks for 日式传统, translucent splashes for 水彩, heavy outline
// for 老派传统, dotwork for 几何与点刺, a script swash for 花体字, a heavy shape covering
// an old mark for 遮盖. Decorative (the card's own copy names the style), keyed by the
// approved item titles in content/styles.json.
export const StyleSwatch: Record<string, React.ReactElement> = {
  "简约线条纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M6 70 L30 38 L42 52 L58 28 L90 70" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="70" cy="22" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  ),
  "黑灰写实纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <circle cx="70" cy="22" r="9" fill="currentColor" opacity="0.25" />
      <circle cx="70" cy="22" r="5.5" fill="currentColor" opacity="0.85" />
      <path d="M6 70 L30 38 L42 52 L58 28 L90 70 Z" fill="currentColor" opacity="0.12" />
      <path d="M58 28 L90 70 L58 70 Z" fill="currentColor" opacity="0.55" />
      <path d="M20 70 L30 56 M27 70 L35 60 M34 70 L40 63" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
      <path d="M6 70 L30 38 L42 52 L58 28 L90 70" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  ),
  "日式传统纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <circle cx="72" cy="26" r="9" fill="currentColor" className="sw-color" />
      <path d="M6 68 C16 42 32 34 44 44 C53 51 51 62 42 63 C36 64 32 58 36 53" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M52 68 C62 52 76 48 90 56" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M6 76 H90" stroke="currentColor" strokeWidth="10" strokeLinecap="round" opacity="0.35" />
    </svg>
  ),
  "水彩纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M16 64 C10 48 24 36 38 42 C48 30 68 36 70 50 C80 54 78 68 66 70 L24 70 C18 70 18 68 16 64 Z" fill="currentColor" className="sw-color" opacity="0.3" />
      <path d="M36 66 C40 54 52 52 58 60 C60 66 54 70 46 70 Z" fill="currentColor" className="sw-color" opacity="0.5" />
      <path d="M10 68 L28 44 L40 56 L56 36 L86 68" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="70" cy="22" r="4" fill="currentColor" className="sw-color" opacity="0.6" />
      <circle cx="80" cy="34" r="1.6" fill="currentColor" className="sw-color" opacity="0.5" />
      <circle cx="22" cy="32" r="1.4" fill="currentColor" opacity="0.4" />
      <circle cx="90" cy="24" r="1.2" fill="currentColor" opacity="0.35" />
    </svg>
  ),
  "老派传统纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <circle cx="48" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M48 22 V70" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M32 32 H64" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M18 54 C18 68 32 78 48 78 C64 78 78 68 78 54" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M18 54 L12 62 M18 54 L27 58 M78 54 L84 62 M78 54 L69 58" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M30 58 C32 66 38 71 45 73 L45 64 Z" fill="currentColor" className="sw-color" opacity="0.5" />
    </svg>
  ),
  "几何与点刺纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M12 70 L38 34 L64 70 Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M24 70 L38 51 M32 70 L40 59" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0.1 6" />
      <path d="M46 70 L56 56" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0.1 5" opacity="0.7" />
      <path d="M64 70 H86 M64 70 L86 46 M86 46 V70" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      <circle cx="74" cy="26" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 5.5" />
    </svg>
  ),
  "花体字纹身": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M62 16 C48 10 30 16 28 28 C26 40 46 40 54 48 C62 56 58 72 44 76 C32 79 20 72 18 62" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M14 84 C38 92 64 88 86 68" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
    </svg>
  ),
  "遮盖用的大构图风格": (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M8 34 C18 28 28 34 26 42 C22 48 12 46 8 40" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.3" />
      <path d="M8 76 C6 52 22 38 42 42 C44 24 66 22 72 40 C90 38 94 60 84 74 C70 86 22 86 8 76 Z" fill="currentColor" />
      <path d="M8 76 C6 52 22 38 42 42 C44 24 66 22 72 40 C90 38 94 60 84 74 C70 86 22 86 8 76 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  ),
};
