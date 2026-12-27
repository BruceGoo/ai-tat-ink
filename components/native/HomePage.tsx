// AI 纹身生成 参考 Tat Ink: the home page. The generator owns the first screen;
// below it the approved drawing: steps beside the artist photo, the style
// overview beside the try-on guide, the free-quota panel, then the cover-up
// sketcher (the route's second tool), the closing action back at the tool, FAQ.
import { HeroTool, Section, Closing } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import TattooDesignTool from "./TattooDesignTool";
import CoverUpSketch from "./CoverUpSketch";
import { Chrome, Lead, Copy, CopySectionView, FaqSection, ToolLink, copyOf } from "./page-parts";

export default function HomePage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const strings = uiStringsFor(config.language);
  const sections = page.sections ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const steps = byId("how-it-works");
  const stylesOverview = byId("styles-overview");
  const artist = byId("show-your-artist");
  const tryOn = byId("try-on-preview");
  const freePlans = byId("free-plans");
  const closing = byId("get-started");
  const priceCta = page.ctas?.[1];
  return (
    <Chrome config={config}>
      <main id="main">
        <HeroTool id="tool" title={page.h1} intro={<Lead text={page.heroText} />}>
          <TattooDesignTool strings={strings} id="tattoo-sketch" />
        </HeroTool>

        <div className="ss-duo">
          {steps ? <CopySectionView section={steps} /> : null}
          {artist ? (
            <Section id={artist.id} title={artist.title}>
              <figure className="ss-figure">
                <picture>
                  {(() => {
                    const stem = "/images/derived/artist-sketching-stencil";
                    return (
                      <>
                        <source type="image/avif" srcSet={`${stem}.w480.avif 480w, ${stem}.w960.avif 960w, ${stem}.w1440.avif 1440w`} sizes="(max-width: 900px) 100vw, 460px" />
                        <source type="image/webp" srcSet={`${stem}.w480.webp 480w, ${stem}.w960.webp 960w, ${stem}.w1440.webp 1440w`} sizes="(max-width: 900px) 100vw, 460px" />
                      </>
                    );
                  })()}
                  <img src="/images/artist-sketching-stencil.png" alt="纹身师在纸稿上为顾客的手臂图案勾勒线条" width={960} height={720} loading="lazy" decoding="async" />
                </picture>
                <figcaption>纹身师的纸稿：生成图在这里面继续，而不是替代它。</figcaption>
              </figure>
              <Copy text={artist.body} />
            </Section>
          ) : null}
        </div>

        <div className="ss-duo">
          {stylesOverview ? (
            <Section id={stylesOverview.id} title={stylesOverview.title}>
              <Copy text={stylesOverview.body} />
              <ul className="ss-style-list">
                {(stylesOverview.items ?? []).map((it, i) => (
                  <li key={it.id ?? i}>
                    <strong>{it.title}</strong>
                    {it.body ? <span>：{it.body}</span> : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {tryOn ? (
            <aside className="ss-guide-card" id={tryOn.id}>
              <h2>{tryOn.title}</h2>
              <Copy text={tryOn.body} />
            </aside>
          ) : null}
        </div>

        {freePlans ? (
          <Section id={freePlans.id} title={freePlans.title}>
            <div className="ss-panel">
              <Copy text={freePlans.body} />
            </div>
          </Section>
        ) : null}

        <Section id="cover-up-tool" title={strings.cover.sectionTitle} lead={strings.cover.sectionLead}>
          <CoverUpSketch strings={strings} id="cover-up" />
        </Section>

        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title ?? "现在就出图"}
            line={closing.body}
            action={
              <div className="ss-close-actions">
                <ToolLink anchor="#tool">{page.ctas?.[0]?.label}</ToolLink>
                {priceCta ? (
                  <a className="ss-quiet-link" href={priceCta.href}>
                    {priceCta.label}
                  </a>
                ) : null}
              </div>
            }
          />
        ) : null}
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}
