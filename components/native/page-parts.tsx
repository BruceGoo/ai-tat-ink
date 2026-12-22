"use client";

// AI 纹身生成 参考 Tat Ink: the parts every native page shares (header, footer, copy sections).
import type { ReactNode } from "react";
import { Brand, Cards, Closing, Faq, Footer, Header, Points, Section, inline } from "../Layout";
import type { NativeRouteProps } from "./registry";
import home from "../../content/home.json";

// The copy's section shape, read from content/*.json (wider than PageContent's index signature).
export type CopyItem = { id?: string; title?: string; body?: string; question?: string; answer?: string; text?: string; cells?: string[] };
export type CopyTable = { caption?: string; columns?: string[]; rows?: { cells?: string[] }[]; lastCheckedAt?: string };
export type CopySection = {
  id?: string; title?: string; lead?: string; body?: string; note?: string;
  items?: CopyItem[]; steps?: CopyItem[]; table?: CopyTable; plan?: string;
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

function CopyTable({ table }: { table: CopyTable }) {
  const columns = table.columns ?? [];
  return (
    <table>
      {table.caption ? <caption>{table.caption}</caption> : null}
      <thead><tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>
        {(table.rows ?? []).map((row, i) => (
          <tr key={i}>{(row.cells ?? []).map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}</tr>
        ))}
      </tbody>
      {table.lastCheckedAt ? <tfoot><tr><td colSpan={columns.length || 1}>核对日期：{table.lastCheckedAt}</td></tr></tfoot> : null}
    </table>
  );
}

/** One copy section in its own order: prose, a table, step list or item cards. */
export function CopySectionView({ section, level = 2 }: { section: CopySection; level?: 2 | 3 }) {
  const title = section.title ?? section.lead;
  return (
    <Section id={section.id} title={title} level={level}>
      <Copy text={section.body} />
      {section.table ? <CopyTable table={section.table} /> : null}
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
export function ToolLink({ children }: { children?: ReactNode }) {
  return <a className="ss-primary" href="/#tattoo-sketch">{children ?? (home as { ctas?: { label: string }[] }).ctas?.[0]?.label ?? "生成我的纹身草图"}</a>;
}

export function ClosingSection({ title, line }: { title: string; line?: string }) {
  return <Closing id="closing" title={title} line={line} action={<ToolLink />} />;
}

const SHORT = { "/refund/": "退款与退订", "/contact/": "联系我们", "/privacy/": "隐私政策", "/terms/": "服务条款", "/cookies/": "Cookie 政策", "/pricing/": "套餐与价格" };

/** Header and footer of every page: the brand, the plan's nav links, every page in the footer. No sign-in (free-first launch). */
export function Chrome({ config, children }: { config: NativeRouteProps["config"]; children: ReactNode }) {
  const links = config.nav.map((n) => <a key={n.href} href={n.href}>{n.label}</a>);
  const groups = config.footerGroups?.length ? config.footerGroups : [];
  const listed = new Set(groups.flatMap((g) => g.links.map((l) => l.href)));
  const rest = config.routes.filter((r) => r.path !== "/" && !listed.has(r.path));
  const columns = [...groups, ...(rest.length ? [{ label: "本站", links: rest.map((r) => ({ label: SHORT[r.path as keyof typeof SHORT] ?? r.title, href: r.path })) }] : [])];
  return (
    <>
      <a className="ss-skip" href="#main">跳到正文</a>
      <Header brand={<Brand name={config.brandName} />} links={links} menuLabel="菜单" />
      {children}
      <Footer smallprint={config.footerNote ? <span>{config.footerNote}</span> : undefined}>
        {columns.map((g) => (
          <div className="ss-footer-col" key={g.label}>
            <h2>{g.label}</h2>
            <ul>{g.links.map((l) => <li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul>
          </div>
        ))}
      </Footer>
    </>
  );
}
