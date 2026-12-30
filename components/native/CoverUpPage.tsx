// 遮盖纹身生成 (/cover-up/): the same free tool, preset for covering an old tattoo — its label,
// placeholder and sample speak cover-up; the copy explains the variant in its own order.
import { HeroTool, Section, Faq, Closing } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TattooSketch from "./TattooSketch";
import { Chrome, Lead, Copy, CopySections, copyOf, type CopySection } from "./page-parts";

export default function CoverUpPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const strings = uiStringsFor(config.language);
  const sections = (page.sections ?? []) as CopySection[];
  const fAt = sections.findIndex((s) => s?.id === "faq");
  const rest = fAt >= 0 ? sections.slice(0, fAt) : sections;
  const faqHead = fAt >= 0 ? sections[fAt] : null;
  const cta = page.ctas?.[0];
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="top" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TattooSketch strings={strings} variant="cover-up" />
        </HeroTool>
        <CopySections sections={rest} />
        {faqHead?.title ? (
          <Section id="faq" title={faqHead.title}>
            {faqHead?.body ? <Copy text={faqHead.body} /> : null}
            <Faq
              items={(page.faq ?? []).map((q, i) => ({
                key: String(i),
                question: q.question ?? q.title ?? "",
                answer: q.answer ?? q.body ?? "",
              }))}
            />
          </Section>
        ) : null}
        {cta ? (
          <Closing
            id="closing"
            title={cta.label}
            action={<a className="ss-primary" href="#tattoo-sketch">{cta.label}</a>}
          />
        ) : null}
      </main>
    </Chrome>
  );
}
