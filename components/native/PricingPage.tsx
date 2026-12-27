// AI 纹身生成 参考 Tat Ink: 价格与套餐。
// 四栏并排（免费、标准、专业、次数包）；月付/年付切换在标题下，两套价格块都在
// HTML 里、切换只换显示；每个付费栏只有一条结账链接，随所选周期换档。
"use client";

import { useEffect, useState } from "react";
import { Section, inline } from "../Layout";
import {
  Chrome,
  Copy,
  CopySectionView,
  FaqSection,
  copyOf,
  type CopySection,
} from "./page-parts";
import type { NativeRouteProps } from "./registry";

type Period = "month" | "year";

// 站长的销售暂停中（publicSalesAllowed=false）：页面只按合同展示档位与价格，
// 不渲染任何结账按钮；恢复售卖后在此加回带 data-shipsite-checkout 的结账链接。

function PeriodBlock({
  product,
  show,
  big,
  unit,
  was,
  note,
  body,
}: {
  product?: string;
  show: boolean;
  big: string;
  unit?: string;
  was?: string;
  note?: string;
  body?: string;
}) {
  return (
    <div
      className="ss-plan-period"
      data-shipsite-plan-option
      data-product={product}
      hidden={product ? !show : undefined}
    >
      <p className="ss-price-line">
        <span className="ss-price-big">
          {big}
          {unit ? <span className="ss-price-unit">{unit}</span> : null}
        </span>
        {was ? <s className="ss-price-was">{was}</s> : null}
      </p>
      {note ? <p className="ss-price-note">{note}</p> : null}
      <Copy text={body} />
    </div>
  );
}

function PlansSection({ section }: { section: CopySection }) {
  const [period, setPeriod] = useState<Period>("month");
  const items = section.items ?? [];
  const find = (t: string) => items.find((i) => i.title === t);
  const free = find("免费");
  const stdMonth = find("标准 · 月付");
  const stdYear = find("标准 · 年付");
  const proMonth = find("专业 · 月付");
  const proYear = find("专业 · 年付");
  const pack = find("次数包 · 60 次");

  return (
    <Section id={section.id} title={section.title}>
      {/* 月付/年付切换在标题下：切换后各档大字价格与按钮同步更新。 */}
      <div className="ss-billing" role="group" aria-label="计费周期">
        <button type="button" aria-pressed={period === "month"} onClick={() => setPeriod("month")}>
          月付
        </button>
        <button type="button" aria-pressed={period === "year"} onClick={() => setPeriod("year")}>
          年付 · 省 21%
        </button>
      </div>
      <Copy text={section.body} />
      <div className="ss-price-grid">
        <article className="ss-price-card">
          <h3 className="ss-plan-head">免费</h3>
          <PeriodBlock big="$0" show body={free?.body} />
          <a className="ss-plan-cta ss-cta-ghost" href="/">用免费额度先试一张</a>
        </article>

        <article className="ss-price-card ss-price-card--rec">
          <h3 className="ss-plan-head">
            标准 <span className="ss-chip">推荐</span>
          </h3>
          <PeriodBlock
            product="standard"
            show={period === "month"}
            big="$5.99"
            was="$11.99"
            note="之后 $11.99/月"
            body={stdMonth?.body}
          />
          <PeriodBlock
            product="standard_yearly"
            show={period === "year"}
            big="$9.50"
            unit="/月"
            note="按 $114 一次性支付年费"
            body={stdYear?.body}
          />
          <p className="ss-note">售卖暂停中，恢复后可在此订阅</p>
          <p className="ss-save-line" aria-live="polite">
            {period === "month" ? "首月省 $6.00（新客）" : "相比按月付省 $29.88/年"}
          </p>
        </article>

        <article className="ss-price-card">
          <h3 className="ss-plan-head">专业</h3>
          <PeriodBlock product="pro" show={period === "month"} big="$23.99" unit="/月" body={proMonth?.body} />
          <PeriodBlock
            product="pro_yearly"
            show={period === "year"}
            big="$19.00"
            unit="/月"
            note="按 $228 一次性支付年费"
            body={proYear?.body}
          />
          <p className="ss-note">售卖暂停中，恢复后可在此订阅</p>
          <p className="ss-save-line" aria-live="polite">
            {period === "month" ? "无首月优惠" : "相比按月付省 $59.88/年"}
          </p>
        </article>

        <article className="ss-price-card">
          <h3 className="ss-plan-head">次数包</h3>
          <PeriodBlock
            product="credits_60"
            show
            big="$12.90"
            note="60 次 · ≈$0.215/次 · 一次付清"
            body={pack?.body}
          />
          <p className="ss-note">售卖暂停中，恢复后可在此购买</p>
          <p className="ss-save-line">不自动续费</p>
        </article>
      </div>
    </Section>
  );
}

// 档位差异一览：真表格，推荐行（标准）着色，核对日期用 <time> 放在表旁一次。
function CompareSection({ section }: { section: CopySection }) {
  const t = section.table;
  if (!t) return <CopySectionView section={section} />;
  return (
    <Section id={section.id} title={section.title}>
      <Copy text={section.body} />
      <table>
        {t.caption ? <caption>{t.caption}</caption> : null}
        <thead>
          <tr>{(t.columns ?? []).map((c) => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {(t.rows ?? []).map((row, i) => (
            <tr key={i} className={(row.cells ?? [])[0] === "标准" ? "ss-row-rec" : undefined}>
              {(row.cells ?? []).map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">{inline(cell)}</th>
                ) : (
                  <td key={j}>{inline(cell)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {t.lastCheckedAt ? (
        <p className="ss-table-note">
          核对日期：<time dateTime={t.lastCheckedAt}>{t.lastCheckedAt}</time>
        </p>
      ) : null}
    </Section>
  );
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const page = copyOf(content);
  // 结账被后端 303 送回时（销售暂停 / 支付未接通 / 访客取消），给一句人话。
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("checkout");
    if (v === "unavailable") {
      setNotice("结账暂时无法完成：站点销售暂未开启或支付尚未接通。你可以先用免费额度出一张，或稍后再来订阅。");
    } else if (v === "cancelled") {
      setNotice("已取消结账，未扣款。你的免费额度不受影响。");
    }
  }, []);

  const renderSection = (s: CopySection) => {
    if (s.id === "plans") return <PlansSection key={s.id} section={s} />;
    if (s.id === "comparison") return <CompareSection key={s.id} section={s} />;
    return <CopySectionView key={s.id} section={s} />;
  };

  return (
    <Chrome config={config}>
      <main id="main">
        <Section id="top" title={page.h1} level={1}>
          {notice ? (
            <p className="ss-notice" role="status">
              {notice}
            </p>
          ) : null}
        </Section>
        {(page.sections ?? []).map(renderSection)}
        <FaqSection faq={page.faq} id="faq" title="常见问题" />
      </main>
    </Chrome>
  );
}
