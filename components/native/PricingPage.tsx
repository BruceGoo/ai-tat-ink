// AI 纹身生成 参考 Tat Ink: plans and prices. The site launches free first, so paid plans are
// shown with nothing to buy today; the free plan links back to the tool.
import { Faq, PlanCard, Plans, Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, Copy, CopySections, ToolLink, copyOf, type CopyItem, type CopySection } from "./page-parts";

const PRICE: Record<string, { amount: string; period?: string; billing?: "month" | "year" }> = {
  "免费版": { amount: "$0" },
  "专业版": { amount: "$9.99", period: "/月", billing: "month" },
  "专业版（年付）": { amount: "$99.90", period: "/年", billing: "year" },
  "工作室版": { amount: "$19.99", period: "/月", billing: "month" },
  "工作室版（年付）": { amount: "$199.90", period: "/年", billing: "year" },
  "单次包 40 张": { amount: "$4.99", period: "/次" },
};

// 各档云端出图额度（数字来自下方各档卡片正文）：给套餐文字段一个可落脚的图表。
const QUOTA = [
  { name: "专业版", label: "300 张 / 月", count: 300 },
  { name: "工作室版", label: "800 张 / 月", count: 800 },
  { name: "单次包 40 张", label: "40 张，不过期", count: 40 },
];

function QuotaChart() {
  const max = Math.max(...QUOTA.map((q) => q.count));
  return (
    <div className="quota-chart">
      <p className="quota-chart-title">各档云端出图额度</p>
      <ul>
        {QUOTA.map((q) => (
          <li key={q.name}>
            <span>{q.name}</span>
            <span className="quota-track">
              <span className="quota-bar" style={{ inlineSize: `${(q.count / max) * 100}%` }} />
            </span>
            <span className="quota-count">{q.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanSection({ section }: { section: CopySection }) {
  const items = section.items ?? [];
  // The approved list order is kept exactly; the grid is split in half so the
  // quota chart lands mid-stretch, within a screen of the paid plans.
  const half = Math.ceil(items.length / 2);
  const first = items.slice(0, half);
  const rest = items.slice(half);
  const card = (i: CopyItem) => {
    const p = PRICE[i.title ?? ""] ?? { amount: "" };
    return (
      <PlanCard key={i.title} name={i.title} price={p.amount} period={p.period} terms={i.body} billing={p.billing}
        action={i.title === "免费版" ? <ToolLink>免费用设备出图</ToolLink> : undefined}>
      </PlanCard>
    );
  };
  return (
    <Section id={section.id} title={section.title}>
      <Copy text={section.body} />
      {/* Two cards a row keeps the terms at a readable measure (45+ characters
          a line); the kit's default auto-fit squeezes four cards to ~199px. */}
      <Plans className="plans-wide">{first.map(card)}</Plans>
      <QuotaChart />
      <Plans className="plans-wide">{rest.map(card)}</Plans>
    </Section>
  );
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  const planSection = page.sections?.find((s) => s.id === "plans");
  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1} lead={<Lead text={page.heroText} />}>
          <p><ToolLink>先免费出 4 张草图</ToolLink></p>
        </Section>
        {planSection ? <PlanSection section={planSection} /> : null}
        <CopySections sections={page.sections} skip={["plans", "faq"]} />
        <Section id="faq" title={page.sections?.find((s) => s.id === "faq")?.title ?? "常见问题"} lead={<Lead text={page.sections?.find((s) => s.id === "faq")?.body} />}>
          <Faq items={(page.faq ?? []).map((q, i) => ({ key: String(i), question: q.question ?? "", answer: q.answer ?? "" }))} />
        </Section>
      </main>
    </Chrome>
  );
}
