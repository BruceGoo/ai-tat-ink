// AI 纹身生成 参考 Tat Ink: /privacy/, the privacy policy.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, Copy, CopySections, copyOf } from "./page-parts";

export default function PrivacyPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="short" title={page.h1} level={1} lead={<Lead text={page.heroText} />} band />
        <CopySections sections={page.sections} />
      </main>
    </Chrome>
  );
}
