// AI 纹身生成 参考 Tat Ink: /cookies/, the cookie policy.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, CopySections, FaqSection, copyOf } from "./page-parts";

export default function CookiesPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="overview" title={page.h1} level={1} lead={<Lead text={page.heroText} />} band />
        <CopySections sections={page.sections} />
        <FaqSection faq={page.faq} />
      </main>
    </Chrome>
  );
}
