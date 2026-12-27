// AI 纹身生成 参考 Tat Ink: /contact/. The drawing: the working form on the first
// screen, with what to write and how fast replies come beside it; the page closes
// with the one thing the form cannot handle. On a phone the form comes first.
import { Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import ContactForm from "./ContactForm";
import { Chrome, Lead, CopySectionView, copyOf } from "./page-parts";
import type { CopySection } from "./page-parts";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const sections = page.sections ?? [];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const reach = byId("how-to-reach");
  const write = byId("what-to-write");
  const cannot = byId("what-we-cannot");
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} lead={<Lead text={page.heroText} />} />
        <div className="ss-duo">
          <div id="message" className="ss-form-panel">
            <ContactForm />
          </div>
          <div className="ss-contact-aside">
            {reach ? <CopySectionView section={reach} /> : null}
            {write ? <CopySectionView section={write} /> : null}
          </div>
        </div>
        {cannot ? <CopySectionView section={cannot} /> : null}
      </main>
    </Chrome>
  );
}
