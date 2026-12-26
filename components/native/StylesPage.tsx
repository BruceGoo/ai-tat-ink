// AI 纹身生成 参考 Tat Ink: /styles/, the tattoo style guide — every style's look,
// where it fits on the body and how to word its prompt, straight from content/styles.json.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, Copy, CopySections, FaqSection, ToolLink, copyOf } from "./page-parts";

export default function StylesPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const closing = page.sections?.find((s) => s.id === "closing");
  const cta = page.ctas?.[0];
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} lead={<Lead text={page.heroText} />} band>
          <p><a className="ss-primary" href={cta?.href ?? "/"}>{cta?.label ?? "去首页生成器选风格出草图"}</a></p>
        </Section>
        <CopySections sections={page.sections} skip={["closing"]} />
        <Section id="closing" title={closing?.title ?? "下一步"}>
          <Copy text={closing?.items?.[0]?.body} />
          <p className="ss-note">选好风格就去<LinkTool /></p>
        </Section>
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}

function LinkTool() {
  return <ToolLink>首页的 AI 纹身生成器</ToolLink>;
}
