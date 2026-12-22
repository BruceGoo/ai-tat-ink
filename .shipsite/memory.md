# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-22 · 免费出图的验收样例要求 8 秒内出 4 张图，但规格同时要求在访客设备上用开源模型（sd-turbo）出图，且首次先下载模型：模型本身体积以 GB 计，没有 WebGPU 的浏览器（WebKit、多数手机）跑不动，真实路径不可能在 8 秒内完成。 — why: 2026-12-22 这一轮核对：sd-turbo 权重约 5 GB（ONNX 版约 2 GB 以上），样例 four-sketches / download-one 的 timeoutMs 为 8000。已向计划方上报，等执行方式或超时改定后再建工具，不要做只为样例走的假分支。 (from run_91a2190c-b19)

## Lessons
- 2026-12-22 · check_design 的 components 检查只读存储的中文正文（用 prose= 提交），不读 variant_defaults；正文需写明主按钮、次要按钮、未就绪、上传区、文本输入、下拉框、滑块各状态才通过。 — why: 第一轮只在 variant_defaults 里写控件状态，检查一直报未指定控件且正文汉字为 0。 (from run_ecbb4ce2-20d)
