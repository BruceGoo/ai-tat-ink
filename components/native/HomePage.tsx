// AI 纹身生成 参考 Tat Ink: the home page. The tool is the first screen; the copy follows in its order.
import { HeroTool, Section, Faq, Cards } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TattooSketch from "./TattooSketch";
import HuatiziLettering from "./HuatiziLettering";
import { Chrome, Lead, Copy, CopySections, ClosingSection, copyOf, type CopySection } from "./page-parts";

export default function HomePage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const strings = uiStringsFor(config.language);
  const sections = (page.sections ?? []) as CopySection[];
  const at = (id: string) => sections.findIndex((s) => s?.id === id);
  const hAt = at("huatizi");
  const cAt = at("closing");
  const fAt = at("faq");
  const huatizi = hAt >= 0 ? sections[hAt] : null;
  const closing = cAt >= 0 ? sections[cAt] : null;
  const faqHead = fAt >= 0 ? sections[fAt] : null;
  const before = sections.slice(0, hAt >= 0 ? hAt : sections.length);
  const after = sections.slice(hAt + 1, cAt >= 0 ? cAt : sections.length);
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="top" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TattooSketch strings={strings} variant="home" />
        </HeroTool>
        <CopySections sections={before} />
        {huatizi?.title ? (
          <Section id="huatizi" title={huatizi.title}>
            <Copy text={huatizi.body} />
            <HuatiziLettering strings={strings} />
            {huatizi.items?.length ? (
              <Cards>
                {huatizi.items.map((item, i) => (
                  <article className="ss-card" key={item.id ?? i}>
                    {item.title ? <h3>{item.title}</h3> : null}
                    <Copy text={item.body ?? item.text} />
                  </article>
                ))}
              </Cards>
            ) : null}
          </Section>
        ) : null}
        <CopySections sections={after} />
        {closing?.title ? (
          <ClosingSection title={closing.title} line={closing.body} id={closing.id} anchor="#tattoo-sketch" />
        ) : null}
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
      </main>
    </Chrome>
  );
}
