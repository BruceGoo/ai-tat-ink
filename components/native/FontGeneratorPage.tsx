// AI 纹身生成 参考 Tat Ink: the tattoo font (lettering) generator page — the same
// generation engine preset for the lettering job: the idea placeholder speaks text
// work ("例如：阿禾…") instead of imagery. The tool owns the first screen; the
// composition follows the plan's rows (steps | cards, prose | cards) and the page
// ends back at the tool with its own verb.
import { HeroTool, Closing } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TattooDesignTool from "./TattooDesignTool";
import { Chrome, Lead, CopySectionView, FaqSection, ToolLink, copyOf } from "./page-parts";
import type { CopySection } from "./page-parts";

const FONT_PLACEHOLDER = "例如：阿禾，细线小字，竖排一行，手腕内侧";

function Duo({ left, right }: { left?: CopySection; right?: CopySection }) {
  if (!left && !right) return null;
  return (
    <div className="ss-duo">
      {left ? <CopySectionView section={left} /> : null}
      {right ? <CopySectionView section={right} /> : null}
    </div>
  );
}

export default function FontGeneratorPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const strings = uiStringsFor(config.language);
  const sections = page.sections ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const rowIds = ["how-it-works", "lettering-styles", "writing-your-idea", "allowance", "get-started"];
  const rest = sections.filter((s) => !rowIds.includes(s.id ?? ""));
  const closing = byId("get-started");
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="tool" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TattooDesignTool strings={strings} id="font-sketch" ideaPlaceholder={FONT_PLACEHOLDER} />
        </HeroTool>
        <Duo left={byId("how-it-works")} right={byId("lettering-styles")} />
        <Duo left={byId("writing-your-idea")} right={byId("allowance")} />
        {rest.map((s, i) => (
          <CopySectionView key={s.id ?? i} section={s} />
        ))}
        <FaqSection faq={page.faq} />
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title ?? "现在就试"}
            line={closing.body}
            action={<ToolLink anchor="#tool">{page.ctas?.[0]?.label ?? "生成我的文字纹身"}</ToolLink>}
          />
        ) : null}
      </main>
    </Chrome>
  );
}
