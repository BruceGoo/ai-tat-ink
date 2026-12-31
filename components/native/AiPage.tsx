// AI 纹身生成 参考 Tat Ink: /ai/, the cost guide ("AI 纹身生成要花钱吗").
// A guide page like /styles/: the approved copy in its order, prices rendered
// from the same plan contract as /pricing/, the generator one click away.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, CopySections, FaqSection, ToolLink, copyOf } from "./page-parts";

export default function AiPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const cta = page.ctas?.[0];
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} band lead={<Lead text={page.heroText} />}>
          {cta ? (
            <p>
              <a className="ss-primary" href={cta.href ?? "/"}>{cta.label}</a>
            </p>
          ) : null}
        </Section>
        <CopySections sections={page.sections} />
        <FaqSection faq={page.faq} />
        <Section id="closing" title="想纹什么，先免费出一版">
          <p><ToolLink>回生成器出草图</ToolLink></p>
        </Section>
      </main>
    </Chrome>
  );
}
