// AI 纹身生成 参考 Tat Ink: the shared header and footer. Free-first launch: no sign-in, nothing for sale.
"use client";
import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "../Layout";
import type { NativeRouteProps } from "../native/registry";

type Config = NativeRouteProps["config"];
const SHORT: Record<string, string> = { "/refund/": "退款与退订", "/contact/": "联系我们", "/privacy/": "隐私政策", "/terms/": "服务条款", "/cookies/": "Cookie 政策", "/pricing/": "价格与套餐" };

/** One desktop row: the mark and its wordmark on the left, the plan's links grouped beside it. */
export function SiteHeader({ config, currentPath: _currentPath }: { config: Config; currentPath?: string }) {
  const raw = (usePathname() ?? "/").replace(/\/+$/, "") || "/";
  const current = raw.endsWith("/index") ? raw.slice(0, -5) || "/" : raw;
  const links = config.nav.map((n) => {
    const href = (n.href ?? "/").replace(/\/+$/, "") || "/";
    const active = href === "/" ? current === "/" : current === href || current.startsWith(href + "/");
    return <a key={href} href={n.href} {...(active ? { "aria-current": "page" as const } : {})}>{n.label}</a>;
  });
  const mark = config.brandLogo ? <img className="ss-mark" src={config.brandLogo} alt="" width={28} height={28} /> : null;
  return <Header brand={<>{mark}<Brand name={config.brandName} /></>} links={links} menuLabel="菜单" />;
}

/** Every page of the site, in its groups, then the smallprint. */
export function SiteFooter({ config }: { config: Config }) {
  const groups = (config.footerGroups ?? []).map((g) => ({ label: g.title ?? (g as { label?: string }).label ?? "", links: g.links }));
  const listed = new Set(groups.flatMap((g) => g.links.map((l) => l.href)));
  const rest = config.routes.filter((r) => r.path !== "/" && !listed.has(r.path));
  const columns = [...groups, ...(rest.length ? [{ label: "本站", links: rest.map((r) => ({ label: SHORT[r.path] ?? r.title, href: r.path })) }] : [])];
  return (
    <Footer smallprint={config.footerNote ? <span>{config.footerNote}</span> : undefined}>
      {columns.map((g) => (
        <div className="ss-footer-col" key={g.label}>
          <h2>{g.label}</h2>
          <ul>{g.links.map((l) => <li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul>
        </div>
      ))}
    </Footer>
  );
}
