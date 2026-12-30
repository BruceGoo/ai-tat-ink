// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Pattern mode (four-sketches).
  sampleIdea: "一枝从手腕长出来的银杏叶，细线，留白多",
  ideaLabel: "想纹什么",
  ideaPlaceholder: "例：一枝线性百合，线条干净，旁边一个小日期",
  ideaLabelCover: "旧纹身的样子，和你想换成什么",
  ideaPlaceholderCover: "例：手腕上有一段 3 厘米的旧字母，想用植物线条盖住",
  styleLabel: "风格",
  placementLabel: "部位",
  styleInk: "线稿",
  styleOldSchool: "老传统",
  styleGeometric: "几何",
  styleMinimal: "简约线条",
  styleWatercolor: "水彩",
  styleBlackGrey: "黑灰写实",
  styleNeoTraditional: "新传统",
  styleBotanical: "植物线条",
  placementWrist: "手腕",
  placementForearm: "手臂",
  placementUpperArm: "大臂",
  placementShoulder: "肩膀",
  placementCalf: "小腿",
  placementBack: "后背",
  placementChest: "胸口",
  placementAnkle: "脚踝",
  startNotReady: "先写下你的纹身想法",
  busy: "正在出图…",
  start: "生成草图",
  stop: "停止",
  checkingDevice: "首次使用：下载模型前，先检查这台设备的出图能力…",
  loadingRuntime: "正在加载绘图引擎（约 11 MB）…",
  downloading: "首次使用：正在下载模型（开源 SD 1.5，约 2.1 GB，只下载这一次，之后留在你的浏览器里）",
  compiling: "模型已就绪，正在为你的显卡编译…",
  drawing: "正在你的设备上画第 {n} / 4 张草图",
  viewLabel: "查看方式",
  viewSketch: "草图",
  viewStencil: "转线稿",
  doneHint: "4 张草图已完成。挑一张下载，拿给纹身师看；「转线稿」是去掉灰度的黑白版，方便描线。",
  partialHint: "已完成的草图可以先看，其余还在画。",
  sketchAlt: "纹身草图 {n}：{idea}",
  download: "下载这张",
  downloadStencil: "下载线稿",
  needIdeaError: "先写下你的纹身想法",
  ideaTrimNote: "想法很长：生成只使用前 600 字，其余仍留在你的输入框里。",
  phraseTrimNote: "短语较长：渲染只使用前 60 字，其余仍留在你的输入框里。",
  fillSampleLabel: "填入示例",
  // Simplified line-art fallback (no WebGPU adapter): honest, labeled as such.
  fallbackNotice: "这台设备没有本机出图需要的网页显卡（WebGPU），已切换到简化线稿模式：下面 4 张是按你的想法绘制的简化示意线稿（非模型出图），可以直接下载带给纹身师讨论。",
  fallbackStage: "简化线稿模式：正在画第 {n} / 4 张…",
  fallbackSheetLabel: "简化示意 · {n}",
  fallbackEngine: "简化线稿模式",
  loadFailed: "绘图模型没能加载完整：请检查网络连接，再按一次「生成草图」重试；一直失败时，把你的想法和浏览器写在联系页告诉我们。",
  runFailed: "这次没画出来。请再按一次重试；一直失败时，把你的想法和浏览器写在联系页告诉我们。",
  frameLabel: "纹身草图生成器",
  // Lettering mode (huatizi-lettering).
  samplePhrase: "Forever",
  phraseLabel: "花体字短语",
  phrasePlaceholder: "例：Forever",
  fontLabel: "花体字字体",
  letteringFontBrush: "Brush 手写体",
  letteringFontLucida: "Lucida 手写体",
  letteringFontSerif: "古典衬线体",
  letteringFontSystem: "系统花体",
  sizeLabel: "字号（像素）",
  spacingLabel: "字间距（像素）",
  letteringStart: "预览花体字",
  letteringNotReady: "输入要渲染的短语",
  needPhraseError: "输入要渲染的短语",
  letteringDoneHint: "预览已生成。确认效果后导出透明 PNG（透明背景），纹身师可以直接把它叠进设计稿。",
  exportPng: "导出透明 PNG",
  exportedHint: "透明 PNG 已下载：{name}",
  letteringAlt: "花体字预览：{phrase}",
  letteringFrameLabel: "花体字纹身预览",
  // Cover-up sample block (the variant's own example, drawn by the real fallback engine).
  coverSampleTitle: "示例：盖住手腕上的旧字母",
  coverSampleCaption: "旧字母（手腕 · 3 厘米）换成藤蔓植物线稿 —— 简化线稿模式画出的示意，非模型出图。",
  coverSampleFill: "把这个例子填进工具",
  coverSampleNote: "示例由本页工具的简化线稿模式画出；装有支持 WebGPU 浏览器的电脑会得到更细腻的模型草图。",
  coverSampleIdea: "手腕上有一段 3 厘米的旧字母，想用植物线条盖住",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): Intl.NumberFormat extends never ? never : string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
