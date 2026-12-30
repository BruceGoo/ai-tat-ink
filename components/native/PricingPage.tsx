// AI 纹身生成 参考 Tat Ink: plans and prices, rendered from the approved copy.
// The site launches free first (publicSalesAllowed: false): the paid plans show
// what they include with nothing to buy today — no sign-in, no checkout control
// anywhere (marked 即将开放购买 below). Only the free plan links back to the tool;
// when sales open, each paid card's action becomes that tier's own checkout link.
// Every price and period here matches backend/pay.mjs TIERS and GET /api/pay/plan.
import { Faq, PlanCard, Plans, Section } from "../Layout";
import type { NativeRouteProps } from "./registry";
import { Chrome, Lead, Copy, CopySections, ToolLink, copyOf, type CopyItem, type CopySection } from "./page-parts";

// 月付、年付与一次性价格（Monetization Contract，与 backend/pay.mjs 一致）。
const PRICE: Record<string, { amount: string; period?: string; billing?: "month" | "year" }> = {
  "免费版": { amount: "$0" },
  "进阶版": { amount: "$9.90", period: "/月", billing: "month" },
  "进阶版（年付）": { amount: "$99", period: "/年", billing: "year" },
  "专业版": { amount: "$19.90", period: "/月", billing: "month" },
  "专业版（年付）": { amount: "$199", period: "/年", billing: "year" },
  "7 日畅用卡": { amount: "$6.90", period: "一次性" },
};

function PlanSection({ section }: { section: CopySection }) {
  const items = section.items ?? [];
  const card = (i: CopyItem) => {
    const p = PRICE[i.title ?? ""] ?? { amount: "" };
    return (
      <PlanCard key={i.title} name={i.title} price={p.amount} period={p.period} terms={i.body} billing={p.billing}
        action={i.title === "免费版"
          ? <ToolLink>免费出 4 张草图</ToolLink>
          : <span className="ss-plan-soon">即将开放购买，现在所有功能免费</span>}>
      </PlanCard>
    );
  };
  return (
    <Section id={section.id} title={section.title}>
      <Copy text={section.body} />
      {/* Two cards a row on desktop keeps the terms at a readable measure; the
          kit's auto-fit squeezes four cards to ~199px (12 characters a line). */}
      <Plans className="plans-pair">{items.map(card)}</Plans>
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
