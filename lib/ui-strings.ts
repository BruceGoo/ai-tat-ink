// AI 纹身生成 参考 Tat Ink — every word the site's own code writes to a visitor,
// by key. Pages pass uiStringsFor(config.language) into client tools; no
// client component invents a visitor-facing literal itself.
export type PlacementNames = Record<"arm" | "calf" | "back" | "chest" | "wrist", string>;
export type StyleNames = Record<"line" | "minimal" | "grey" | "trad" | "geo", string>;

export type UiStrings = {
  menuLabel: string;
  account: {
    google: string; email: string; emailLink: string; sent: string; retry: string; close: string;
    signIn: string; comingSoon: string; signOut: string; manage: string; upgrade: string; account: string;
  };
  design: {
    toolLabel: string;
    ideaLabel: string; ideaPlaceholder: string; ideaHint: string;
    styleLabel: string; placementLabel: string;
    styles: StyleNames; placements: PlacementNames;
    startNotReady: string; startReady: string;
    busyStageQueue: string; busyStageDraw: string; busyElapsed: string; busyTooLong: string;
    doneHint: string; downloadOne: string; sketchAlt: string;
    quotaAnon: string; quotaMember: string; quotaPlan: string;
    errorIdea: string; runFailed: string; networkFailed: string; keyMissing: string;
    verifyMissing: string; verifyLabel: string;
    dailyLimitHit: string; monthlyLimitHit: string; planLimitHit: string;
    loginHint: string; seePricing: string;
  };
  cover: {
    toolLabel: string; sectionTitle: string; sectionLead: string;
    cpLabel: string; themeLabel: string; themePlaceholder: string;
    startNotReady: string; startReady: string;
    doneHint: string; downloadOne: string; sketchAlt: string; failed: string;
    annSize: string; annFlow: string; annSpace: string; annGrey: string;
  };
  tryOn: {
    toolLabel: string;
    photoLabel: string; photoHint: string; designLabel: string; designHint: string;
    sizeLabel: string; rotateLabel: string; opacityLabel: string;
    startNotReady: string; startReady: string; busy: string;
    dragHint: string; changeHint: string;
    photoErr: string; designErr: string;
    doneHint: string; downloadOne: string;
  };
};

const ZH: UiStrings = {
  menuLabel: "菜单",
  account: {
    google: "用 Google 继续", email: "邮箱", emailLink: "发送登录链接",
    sent: "登录链接已发出，去邮箱查收。", retry: "链接没能发出，请再试一次。", close: "关闭",
    signIn: "登录", comingSoon: "登录即将开放", signOut: "退出登录",
    manage: "管理订阅", upgrade: "升级套餐", account: "账户",
  },
  design: {
    toolLabel: "AI 纹身设计生成",
    ideaLabel: "你的想法",
    ideaPlaceholder: "例：山与雾中的独行者，水墨感，安静",
    ideaHint: "一句话说清主体、细节和想要的情绪",
    styleLabel: "风格",
    placementLabel: "部位",
    styles: { line: "线条", minimal: "极简", grey: "黑灰", trad: "传统", geo: "几何" },
    placements: { arm: "手臂", calf: "小腿", back: "后背", chest: "胸口", wrist: "手腕" },
    startNotReady: "先写下想纹的东西",
    startReady: "开始生成，出 4 张设计图",
    busyStageQueue: "已提交，正在排队…",
    busyStageDraw: "正在画你的 4 张设计图…",
    busyElapsed: "已等 {n} 秒",
    busyTooLong: "还在画。通常是队列高峰——页面开着就会自己更新，不用重新提交。",
    doneHint: "四张都已生成。挑最接近的一张下载 PNG；只改一两个词再生成，对比差异。",
    downloadOne: "下载 PNG",
    sketchAlt: "生成的纹身设计图 {n}／4，1024×1024 PNG",
    quotaAnon: "每个访客每天免费 1 次，今天还可用 {n} 次。",
    quotaMember: "本月免费额度还剩 {n} 次（每月 30 次）。",
    quotaPlan: "本月套餐额度还剩 {left} 次，另有加购 {pack} 次。",
    errorIdea: "描述里要有内容才能生成：写一句你想纹的东西。",
    runFailed: "这次生成没有成功。你的想法还留着，直接再试一次。",
    networkFailed: "连不上生成服务，检查网络后再试一次。",
    keyMissing: "出图服务还没有接入：站长完成接入后，这里会自动恢复，你不用做任何设置。",
    verifyMissing: "匿名出图的人机验证还没接入：站长接入后匿名就能直接出图，登录使用不受影响。",
    verifyLabel: "安全确认",
    dailyLimitHit: "今天的 1 次免费生成已用完，明天再来就能继续。",
    monthlyLimitHit: "本月 30 次免费额度已用完，下个月 1 日自动恢复。想更频繁地出图，可以看看价格与套餐。",
    planLimitHit: "本月套餐额度已用完：下月自动恢复，或加购次数包继续出图。",
    loginHint: "用 Google 登录领免费额度",
    seePricing: "看看价格与套餐",
  },
  cover: {
    toolLabel: "遮盖构思草图",
    sectionTitle: "旧纹身要遮盖？先画四张遮盖草图",
    sectionLead: "选好旧纹身的部位、用一句话说清它现在是什么样子，浏览器当场画出 4 张遮盖构思草图：构图走向、建议尺寸和留白都标在图上，可逐张下载 PNG，拿去和纹身师讨论方案。",
    cpLabel: "旧纹身位置",
    themeLabel: "旧纹身主题",
    themePlaceholder: "例：一个旧的心形图腾",
    startNotReady: "先写下旧纹身的主题",
    startReady: "画出 4 张遮盖草图",
    doneHint: "四张草图都画好了。它们是遮盖方案的构思稿：看走向和留白够不够盖住旧图，不是最终设计。",
    downloadOne: "下载 PNG",
    sketchAlt: "遮盖构思草图 {n}／4，{placement}部位的构图线稿",
    failed: "草图没画出来，再试一次。",
    annSize: "建议 {n} cm",
    annFlow: "线条走向",
    annSpace: "留白",
    annGrey: "黑灰层次",
  },
  tryOn: {
    toolLabel: "上身预览合成",
    photoLabel: "你的照片",
    photoHint: "手臂或小腿的清晰照片，手机拍的就行",
    designLabel: "设计图",
    designHint: "透明背景 PNG 效果最好",
    sizeLabel: "大小",
    rotateLabel: "角度",
    opacityLabel: "透明度",
    startNotReady: "先放入照片和设计图",
    startReady: "合成上身预览",
    busy: "正在合成…",
    dragHint: "在预览上拖动图案可调整位置",
    changeHint: "调整大小、角度、透明度，预览实时跟着变。",
    photoErr: "这张照片读不出来，换一张 JPG 或 PNG 试试。",
    designErr: "这张设计图读不出来，换一张 PNG 或 JPG 试试。",
    doneHint: "合成完成。保存 PNG 发给纹身师确认位置；照片和设计图没有离开你的设备。",
    downloadOne: "保存预览 PNG",
  },
};

/** Simple {name} interpolation for the strings above. */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : whole);
}

export function uiStringsFor(language: string): UiStrings {
  void language;
  return ZH;
}

/** Plan tier ids as the pricing contract names them → the names shown to visitors. */
export function planDisplayName(planId: string | undefined): string {
  switch (planId) {
    case "standard": return "标准 · 月付";
    case "standard_yearly": return "标准 · 年付";
    case "pro": return "专业 · 月付";
    case "pro_yearly": return "专业 · 年付";
    case "credits_60": return "次数包 · 60 次";
    default: return "免费";
  }
}
