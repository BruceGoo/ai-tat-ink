// AI 纹身生成 参考 Tat Ink: /styles/, the style library. A guide page: the approved
// copy in its order, the generator one click away (the top CTA and the intro's
// link to the home tool) — not a second copy of the tool on a guide page.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, CopySectionView, FaqSection, copyOf } from "./page-parts";
import { StyleSwatch } from "./StyleSwatch";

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
        {/* The style list gets its code-drawn swatch above each card's title: the page
            promises "每种长什么样", and the swatch is that, not another paragraph. */}
        {page.sections?.map((s, i) =>
          s.id === "list"
            ? <CopySectionView key={s.id ?? i} section={s} swatches={StyleSwatch} />
            : <CopySectionView key={s.id ?? i} section={s} />
        )}
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}
