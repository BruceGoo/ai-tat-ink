// AI 纹身生成 参考 Tat Ink: /styles/, the tattoo style guide. The drawing: a wide
// column of style cards (each one able to enter the tool) beside a sticky "how to
// choose" aside, then the from-style-to-design prose carries the page's one action
// back at the generator, and the FAQ follows before the footer.
import { Closing, Section, inline } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, Copy, CopySectionView, FaqSection, ToolLink, copyOf } from "./page-parts";
import type { CopySection } from "./page-parts";

function StyleCards({ section }: { section?: CopySection }) {
  if (!section) return null;
  return (
    <Section id={section.id} title={section.title} lead={section.lead ? <Lead text={section.lead} /> : undefined}>
      <Copy text={section.body} />
      <div className="ss-style-grid">
        {(section.items ?? []).map((it, i) => (
          <article className="ss-card ss-style-card" key={it.id ?? i}>
            <h3>{inline(it.title ?? "")}</h3>
            <Copy text={it.body ?? it.text} />
            <a className="ss-quiet-link" href="/#tattoo-sketch">以此风格生成</a>
          </article>
        ))}
      </div>
      {section.note ? <p className="ss-note">{inline(section.note)}</p> : null}
    </Section>
  );
}

export default function StylesPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const sections = page.sections ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const styleList = byId("style-list");
  const choose = byId("choose-style");
  const closing = byId("from-style-to-design");
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} lead={<Lead text={page.heroText} />} />
        <div className="ss-duo ss-duo-84">
          <StyleCards section={styleList} />
          {choose ? (
            <div className="ss-aside-sticky">
              <CopySectionView section={choose} />
            </div>
          ) : null}
        </div>
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title ?? "选定风格，就回生成器"}
            line={closing.body}
            action={<ToolLink anchor="/#tattoo-sketch">{page.ctas?.[0]?.label ?? "去生成我的纹身设计图"}</ToolLink>}
          />
        ) : null}
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}
