// AI 纹身生成 参考 Tat Ink: the home page. The tool is the first screen; the copy follows in its order.
import { HeroTool } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TattooSketch from "./TattooSketch";
import { Chrome, ClosingSection, Lead, Copy, CopySections, FaqSection, copyOf } from "./page-parts";

export default function HomePage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const last = page.sections?.[page.sections.length - 1];
  const rest = page.sections?.slice(0, -1) ?? [];
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="top" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TattooSketch strings={uiStringsFor(config.language)} />
        </HeroTool>
        <CopySections sections={rest} />
        <FaqSection faq={page.faq} />
        <ClosingSection title={last?.title ?? "开始画你的草图"} line={last?.body} id={last?.id} anchor="#tattoo-sketch" />
      </main>
    </Chrome>
  );
}
