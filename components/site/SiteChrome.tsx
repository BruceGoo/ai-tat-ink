// AI 纹身生成 参考 Tat Ink: the shared header and footer. The product has accounts
// (Google sign-in), so the header's right end is the account area.
"use client";
import { usePathname } from "next/navigation";
import { AccountArea } from "../AccountArea";
import { Brand, Footer, Header } from "../Layout";
import type { NativeRouteProps } from "../native/registry";

type Config = NativeRouteProps["config"];
const SHORT: Record<string, string> = { "/refund/": "退款与退订", "/contact/": "联系我们", "/privacy/": "隐私政策", "/terms/": "服务条款", "/cookies/": "Cookie 政策", "/pricing/": "价格与套餐" };
// The pricing contract's tier names, for the account area's plan line.
const PLAN_NAMES: Record<string, string> = { free: "免费版", pro: "进阶版", pro_yearly: "进阶版（年付）", expert: "专业版", expert_yearly: "专业版（年付）", pass7: "7 日畅用卡" };

/** One desktop row: the mark and its wordmark on the left, the plan's links grouped beside it. */
export function SiteHeader({ config, currentPath: _currentPath }: { config: Config; currentPath?: string }) {
  const raw = (usePathname() ?? "/").replace(/\/+$/, "") || "/";
  const current = raw.endsWith("/index") ? raw.slice(0, -5) || "/" : raw;
  const links = config.nav.map((n) => {
    const href = (n.href ?? "/").replace(/\/+$/, "") || "/";
    const active = href === "/" ? current === "/" : current === href || current.startsWith(href + "/");
    return <a key={href} href={n.href} {...(active ? { "aria-current": "page" as const } : {})}>{n.label}</a>;
  });
  // One account area per width, at the row's right end; the kit's phone drawer
  // keeps its own links column, so the control stays beside it at every width.
  const account = config.runtimeRequirements?.requiresAuth ? (
    <AccountArea
      pricingHref="/pricing/"
      planName={(id) => PLAN_NAMES[id] ?? id}
      labels={{
        signIn: "登录",
        comingSoon: "登录功能即将上线",
        signOut: "退出登录",
        manage: "管理订阅",
        upgrade: "升级",
        account: "账号",
        plan: (name) => `套餐：${name}`,
        close: "关闭",
      }}
    />
  ) : null;
  return <Header brand={<Brand name={config.brandName} logo={config.brandLogo} />} links={links} actions={account} menuLabel="菜单" />;
}

/** Every page of the site, in its groups, then the smallprint. */
export function SiteFooter({ config }: { config: Config }) {
  const raw = (usePathname() ?? "/").replace(/\/+$/, "") || "/";
  const current = raw.endsWith("/index") ? raw.slice(0, -5) || "/" : raw;
  const groups = (config.footerGroups ?? []).map((g) => ({ label: g.title ?? (g as { label?: string }).label ?? "", links: g.links }));
  const listed = new Set(groups.flatMap((g) => g.links.map((l) => l.href)));
  const rest = config.routes.filter((r) => r.path !== "/" && !listed.has(r.path));
  const columns = [...groups, ...(rest.length ? [{ label: "本站", links: rest.map((r) => ({ label: SHORT[r.path] ?? r.title, href: r.path })) }] : [])];
  // show_last_updated: the page's own lastModified, else the newest one the
  // site records — one shared marker in the footer smallprint.
  const routeFor = (path: string) => config.routes.find((r) => ((r.path ?? "/").replace(/\/+$/, "") || "/") === path);
  const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = isDate(routeFor(current)?.lastModified)
    ? routeFor(current)?.lastModified
    : config.routes.map((r) => r.lastModified).filter(isDate).sort().at(-1);
  const updated = date ? `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日` : null;
  return (
    <Footer smallprint={<>
      {config.footerNote ? <span>{config.footerNote}</span> : null}
      {date && updated ? <span className="ss-footer-updated">最后更新：<time dateTime={date}>{`${date.slice(0, 4)}年${updated}`}</time></span> : null}
    </>}>
      {columns.map((g) => (
        <div className="ss-footer-col" key={g.label}>
          <h2>{g.label}</h2>
          <ul>{g.links.map((l) => <li key={l.href}><a href={l.href}>{l.label}</a></li>)}</ul>
        </div>
      ))}
    </Footer>
  );
}
