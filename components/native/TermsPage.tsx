// AI 纹身生成 参考 Tat Ink: /terms/, the terms of service.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Copy, CopySections, copyOf } from "./page-parts";

export default function TermsPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="brief" title={page.h1} level={1} lead={<Copy text={page.heroText} />} band />
        <CopySections sections={page.sections} />
      </main>
    </Chrome>
  );
}
