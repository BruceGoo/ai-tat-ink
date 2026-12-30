// AI 纹身生成 参考 Tat Ink: the parts every native page shares (header, footer, copy sections).
import type { ReactNode } from "react";
import { Cards, Closing, Faq, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import home from "../../content/home.json";
import imageManifest from "../../lib/image-manifest.json";

// The copy's section shape, read from content/*.json (wider than PageContent's index signature).
export type CopyItem = { id?: string; title?: string; body?: string; question?: string; answer?: string; text?: string; cells?: string[] };
export type CopyTable = { caption?: string; columns?: string[]; rows?: { cells?: string[] }[]; lastCheckedAt?: string };
export type CopySection = {
  id?: string; title?: string; lead?: string; body?: string; note?: string;
  items?: CopyItem[]; steps?: CopyItem[]; table?: CopyTable; plan?: string;
  image?: { src: string; alt: string; caption?: string; credit?: string; sourceUrl?: string; width: number; height: number };
};
export type CopyPage = {
  title?: string; h1?: string; heroText?: string; description?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: CopySection[];
  faq?: CopyItem[];
};

/** The copy prop as the page reads it: the file is the approved copy, its keys are this site's own. */
export function copyOf(content: NativeRouteProps["content"]): CopyPage {
  return content as unknown as CopyPage;
}

const paragraphs = (text?: string) => (text ? text.split(/\n{2,}/).filter((t) => t.trim()) : []);

export function Copy({ text }: { text?: string }) {
  return <>{paragraphs(text).map((t, i) => <p key={i}>{inline(t)}</p>)}</>;
}

/** Copy set inside the kit's lead <p>: block spans, never a nested paragraph. */
export function Lead({ text }: { text?: string }) {
  return <>{paragraphs(text).map((t, i) => <span key={i} className="ss-lead-p">{inline(t)}</span>)}</>;
}

function CopyTable({ table }: { table: CopyTable }) {
  const columns = table.columns ?? [];
  return (
    <table>
      {table.caption ? <caption>{table.caption}</caption> : null}
      <thead><tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>
        {(table.rows ?? []).map((row, i) => (
          <tr key={i}>{(row.cells ?? []).map((cell, j) => (j === 0 ? <th key={j} scope="row">{inline(cell)}</th> : <td key={j}>{inline(cell)}</td>))}</tr>
        ))}
      </tbody>
      {table.lastCheckedAt ? <tfoot><tr><td colSpan={columns.length || 1}>核对日期：{table.lastCheckedAt}</td></tr></tfoot> : null}
    </table>
  );
}

type CopyImage = NonNullable<CopySection["image"]>;
type ManifestEntry = { variants?: { src: string; width: number; format: string }[] };

/** The picture a section names: srcSet from lib/image-manifest.json (scripts/optimize-images.mjs writes
 *  variants under /images/derived/), falling back to the original src when no variant exists. */
function CopyFigure({ image }: { image: CopyImage }) {
  const entry = (imageManifest as Record<string, ManifestEntry>)[image.src];
  const byFormat = (format: string) =>
    (entry?.variants ?? []).filter((v) => v.format === format).map((v) => `${v.src} ${v.width}w`).join(", ");
  const avif = byFormat("avif");
  const webp = byFormat("webp");
  const fallback = entry?.variants?.find((v) => v.format === "webp")?.src ?? image.src;
  return (
    <figure className="ss-figure">
      <picture>
        {avif ? <source type="image/avif" srcSet={avif} sizes="(max-width: 600px) 100vw, 720px" /> : null}
        {webp ? <source type="image/webp" srcSet={webp} sizes="(max-width: 600px) 100vw, 720px" /> : null}
        <img src={fallback} alt={image.alt} width={image.width} height={image.height} loading="lazy" decoding="async" />
      </picture>
      {image.caption || image.credit ? (
        <figcaption>
          {image.caption ? <span>{image.caption}</span> : null}
          {image.sourceUrl ? (
            <> 图源：<a href={image.sourceUrl} target="_blank" rel="noopener noreferrer">{image.credit ?? image.sourceUrl}</a></>
          ) : image.credit ? (
            <> 图源：{image.credit}</>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** One copy section in its own order: prose, a table, step list or item cards. */
export function CopySectionView({ section, level = 2 }: { section: CopySection; level?: 2 | 3 }) {
  const title = section.title ?? section.lead;
  return (
    <Section id={section.id} title={title} level={level}>
      <Copy text={section.body} />
      {section.table ? <CopyTable table={section.table} /> : null}
      {section.image ? <CopyFigure image={section.image} /> : null}
      {section.steps?.length ? (
        <Points ordered items={section.steps.map((s) => ({ title: s.title, text: s.body ?? s.text }))} />
      ) : null}
      {section.items?.length && !section.items[0].question ? (
        <Cards>
          {section.items.map((item, i) => (
            <article className="ss-card" key={item.id ?? i}>
              {item.title ? <h3>{inline(item.title)}</h3> : null}
              <Copy text={item.body ?? item.text} />
            </article>
          ))}
        </Cards>
      ) : null}
      {section.note ? <p className="ss-note">{inline(section.note)}</p> : null}
    </Section>
  );
}

export function CopySections({ sections, skip = [] }: { sections?: CopySection[]; skip?: string[] }) {
  return <>{(sections ?? []).filter((s) => !skip.includes(s.id ?? "")).map((s, i) => <CopySectionView key={s.id ?? i} section={s} />)}</>;
}

export function FaqSection({ faq, id = "faq", title = "常见问题" }: { faq?: CopyItem[]; id?: string; title?: string }) {
  if (!faq?.length) return null;
  return (
    <Section id={id} title={title}>
      <Faq items={faq.map((q, i) => ({ key: String(i), question: q.question ?? q.title ?? "", answer: q.answer ?? q.body ?? "" }))} />
    </Section>
  );
}

/** The page's one back-to-the-tool action: a filled link to the home page's tool. */
export function ToolLink({ children, anchor }: { children?: ReactNode; anchor?: string }) {
  return <a className="ss-primary" href={anchor ?? "/#tattoo-sketch"}>{children ?? (home as { ctas?: { label: string }[] }).ctas?.[0]?.label ?? "生成我的纹身草图"}</a>;
}

export function ClosingSection({ title, line, id, anchor }: { title: string; line?: string; id?: string; anchor?: string }) {
  return <Closing id={id ?? "closing"} title={title} line={line} action={<ToolLink anchor={anchor} />} />;
}

/** Header and footer of every page: the brand, the plan's nav links, every page in the footer. */
export function Chrome({ config, children }: { config: NativeRouteProps["config"]; children: ReactNode }) {
  return (
    <>
      <a className="ss-skip" href="#main">跳到正文</a>
      <SiteHeader config={config} />
      {children}
      <SiteFooter config={config} />
    </>
  );
}
