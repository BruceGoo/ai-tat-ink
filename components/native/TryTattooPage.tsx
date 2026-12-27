// AI 纹身生成 参考 Tat Ink: the try-on preview page. The composite tool owns the
// first screen (photo + design in, canvas preview out, everything in the browser);
// the composition follows the plan's rows (steps | cards, prose | cards), the
// privacy prose runs full width, and the page ends back at the tool.
import { HeroTool, Closing } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TryOnComposite from "./TryOnComposite";
import { Chrome, Lead, CopySectionView, FaqSection, ToolLink, copyOf } from "./page-parts";
import type { CopySection } from "./page-parts";

function Duo({ left, right }: { left?: CopySection; right?: CopySection }) {
  if (!left && !right) return null;
  return (
    <div className="ss-duo">
      {left ? <CopySectionView section={left} /> : null}
      {right ? <CopySectionView section={right} /> : null}
    </div>
  );
}

export default function TryTattooPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const strings = uiStringsFor(config.language);
  const sections = page.sections ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const rowIds = ["how-it-works", "photo-tips", "style-note", "preview-limits", "privacy", "start-preview"];
  const rest = sections.filter((s) => !rowIds.includes(s.id ?? ""));
  const closing = byId("start-preview");
  const privacy = byId("privacy");
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="tool" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TryOnComposite strings={strings} id="tryon" />
        </HeroTool>
        <Duo left={byId("how-it-works")} right={byId("photo-tips")} />
        <Duo left={byId("style-note")} right={byId("preview-limits")} />
        {privacy ? <CopySectionView section={privacy} /> : null}
        {rest.map((s, i) => (
          <CopySectionView key={s.id ?? i} section={s} />
        ))}
        <FaqSection faq={page.faq} />
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title ?? "现在就试一张"}
            line={closing.body}
            action={<ToolLink anchor="#tool">上传照片，试一张</ToolLink>}
          />
        ) : null}
      </main>
    </Chrome>
  );
}
