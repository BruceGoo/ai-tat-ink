// AI 纹身生成 参考 Tat Ink: how to reach the site. A working form first, then what to write.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import ContactForm from "./ContactForm";
import { Chrome, Lead, Copy, CopySections, copyOf } from "./page-parts";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="write" title={page.h1} level={1} lead={<Lead text={page.heroText} />}>
          <ContactForm />
        </Section>
        <CopySections sections={page.sections} />
      </main>
    </Chrome>
  );
}
