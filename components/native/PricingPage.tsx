// AI 纹身生成 参考 Tat Ink: plans and prices. The site launches free first, so paid plans are
// shown with nothing to buy today; the free plan links back to the tool.
import { Faq, PlanCard, Plans, Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Copy, CopySections, ToolLink, copyOf, type CopyItem, type CopySection } from "./page-parts";

const PRICE: Record<string, { amount: string; period?: string; billing?: "month" | "year" }> = {
  免费版: { amount: "$0" },
  专业版: { amount: "$9.99", period: "/月", billing: "month" },
  专业版 年付: { amount: "$99.99", period: "/年", billing: "year" },
  工作室版: { amount: "$19.99", period: "/月", billing: "month" },
  工作室版 年付: { amount: "$199.99", period: "/年", billing: "year" },
  "40 次出图包": { amount: "$6.99" },
  "160 次出图包": { amount: "$19.99" },
};

function PlanSection({ section }: { section: CopySection }) {
  const items = section.items ?? [];
  const recurring = items.filter((i) => PRICE[i.title ?? ""]?.billing);
  const once = items.filter((i) => !PRICE[i.title ?? ""]?.billing);
  const card = (i: CopyItem) => {
    const p = PRICE[i.title ?? ""] ?? { amount: "" };
    return (
      <PlanCard key={i.title} name={i.title} price={p.amount} period={p.period} terms={i.body} billing={p.billing}
        action={i.title === "免费版" ? <ToolLink>免费用设备出图</ToolLink> : <p className="ss-hint">即将开通，今天暂不能购买</p>}>
      </PlanCard>
    );
  };
  return (
    <Section id={section.id} title={section.title}>
      <Copy text={section.body} />
      <Plans periods={{ month: "按月", year: "按年" }}>{recurring.map(card)}</Plans>
      <Plans>{once.map(card)}</Plans>
    </Section>
  );
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const planSection = page.sections?.find((s) => s.id === "plans");
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} lead={<Copy text={page.heroText} />}>
          <p><ToolLink>先免费出 4 张草图</ToolLink></p>
        </Section>
        {planSection ? <PlanSection section={planSection} /> : null}
        <CopySections sections={page.sections} skip={["plans", "faq"]} />
        <Section id="faq" title={page.sections?.find((s) => s.id === "faq")?.title ?? "常见问题"} lead={<Copy text={page.sections?.find((s) => s.id === "faq")?.body} />}>
          <Faq items={(page.faq ?? []).map((q, i) => ({ key: String(i), question: q.question ?? "", answer: q.answer ?? "" }))} />
        </Section>
      </main>
    </Chrome>
  );
}
