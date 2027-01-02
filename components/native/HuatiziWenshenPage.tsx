// 花体字纹身生成器 (/huatizi-wenshen/): the lettering tool with the page around it — what to write,
// how to pick the script fonts, size and spacing, and how the transparent export reaches the artist.
import { HeroTool, Section, Faq, Closing } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import HuatiziLettering from "./HuatiziLettering";
import { Chrome, Lead, Copy, CopySections, copyOf, type CopySection } from "./page-parts";

export default function HuatiziWenshenPage({ content, config }: NativeRouteProps) {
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
          <HuatiziLettering strings={strings} />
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
            action={<a className="ss-primary" href="#huatizi-lettering">{cta.label}</a>}
          />
        ) : null}
      </main>
    </Chrome>
  );
}
