// /huatizi-wenshen/ — 花体字纹身生成器. The route contract (title, description,
// canonical) lives in lib/site-config.json and the approved copy in
// content/huatizi-wenshen.json; this entry only wires them through the shared
// PageRenderer. The old /new-page/ address serves the same page as a canonical
// alias (see its route entry in lib/site-config.json) and never 404s.
import type { Metadata } from "next";
import { siteConfig } from "../../lib/site-config";
import { loadPageContent } from "../../lib/content-loader";
import { PageRenderer } from "../../components/PageRenderer";

export const dynamic = "force-static";

function requireHuatiziRoute() {
  const found = siteConfig.routes.find((r) => r.path === "/huatizi-wenshen/");
  if (!found) throw new Error("missing_route:/huatizi-wenshen/");
  return found;
}

const route = requireHuatiziRoute();

export async function generateMetadata(): Promise<Metadata> {
  const content = await loadPageContent(route.contentKey, route);
  return {
    title: content.title || route.title || content.h1,
    description: (content.description || route.description || content.heroText || content.h1).slice(0, 300),
  };
}

export default async function Page() {
  const content = await loadPageContent(route.contentKey, route);
  return <PageRenderer route={route} content={content} config={siteConfig} />;
}
