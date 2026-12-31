// AI 纹身生成 参考 Tat Ink: /styles/, the style library. A guide page: the approved
// copy in its order, the generator one click away (the top CTA and the intro's
// link to the home tool) — not a second copy of the tool on a guide page.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, CopySections, FaqSection, copyOf } from "./page-parts";

export default function StylesPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const cta = page.ctas?.[0];
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} band>
          {cta ? (
            <p>
              <a className="ss-primary" href={cta.href ?? "/"}>{cta.label}</a>
            </p>
          ) : null}
        </Section>
        <CopySections sections={page.sections} />
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}
