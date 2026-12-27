// AI 纹身生成 参考 Tat Ink: Stripe payments (Monetization Contract, pricing.md contract_version
// monetization/1.3). Paid tiers only: standard / pro by month or year, and the 60-credit pack.
// The free tier (anon 1/day, member 30/month) is never sold.
import { json, fail, readJson, requireUser, getSession, hex, sha, now, visitorOf } from "./util.mjs";

export const TIERS = {
  standard: { tier: "standard", period: "month", amount: 11.99, quota: 150, intro: 5.99, name: "标准 · 月付" },
  standard_yearly: { tier: "standard_yearly", period: "year", amount: 114, quota: 150, name: "标准 · 年付" },
  pro: { tier: "pro", period: "month", amount: 23.99, quota: 400, name: "专业 · 月付" },
  pro_yearly: { tier: "pro_yearly", period: "year", amount: 228, quota: 400, name: "专业 · 年付" },
  credits_60: { tier: "credits_60", period: "once", amount: 12.9, credits: 60, name: "次数包 · 60 次" },
};
export const TIER_MONTHLY = { standard: 150, standard_yearly: 150, pro: 400, pro_yearly: 400 };
export const ANON_DAILY = 1;
export const MEMBER_FREE_MONTHLY = 30;
const SUBS = ["standard", "standard_yearly", "pro", "pro_yearly"];

const keyOf = (env) => env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : (env.PAYMENT_TEST_SECRET_KEY || env.PAYMENT_SECRET_KEY);
const liveKey = (key) => /^(sk|rk)_live_/.test(key || "");
const stripe = async (env, method, path, form) => {
  const key = keyOf(env);
  if (!key) fail(503, "payment_not_connected");
  const res = await fetch(`https://api.stripe.com/v1${path}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" }, body: form ? new URLSearchParams(form).toString() : undefined, signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  return { res, data };
};
const ok = (r) => r.res.ok;
const cents = (n) => Math.round(n * 100);

// Local funnel record (aggregate, no identifiers): checkout_started on session creation,
// purchase / refund only after verified settlement. Order ids appear only as a digest.
async function report(env, name, props) {
  try {
    const p = { ...props };
    if (env.SHIPSITE_EVENT_VERSION) p.site_version_id = String(env.SHIPSITE_EVENT_VERSION).slice(0, 80);
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, '/api/pay/', ?, ?, '')")
      .bind("evt_" + hex(16), name, JSON.stringify(p), now()).run();
  } catch { /* analytics must never break payment */ }
}
const digest = async (orderId) => (await sha(orderId)).slice(0, 16);

export async function payStatus(env) {
  const key = keyOf(env);
  const bound = Boolean(key);
  const priceIds = (env.STRIPE_PRICE_IDS ? env.STRIPE_PRICE_IDS.split(",") : []).filter(Boolean).map((p) => p.split("=")[1] || p);
  return json({
    keysBound: bound,
    mode: !bound ? "setup" : liveKey(key) ? "live" : "test",
    ready: bound && env.PUBLIC_SALES_ALLOWED === "true",
    publicSalesAllowed: env.PUBLIC_SALES_ALLOWED === "true",
    provider: "stripe",
    project: env.SHIPSITE_PROJECT_ID || null,
    products: priceIds,
    tiers: Object.fromEntries(Object.entries(TIERS).map(([id, t]) => [id, { tier: t.tier, period: t.period, amount: t.amount }])),
  });
}

// The pricing contract snapshot: every paid tier's quota and entitlements, different from free.
export async function payPlan(env) {
  const key = keyOf(env);
  const bound = Boolean(key);
  const mode = !bound ? "setup" : liveKey(key) ? "live" : "test";
  const plans = Object.entries(TIERS).map(([id, t]) => ({
    id,
    tierId: t.tier,
    name: t.name,
    period: t.period,
    price: t.amount,
    currency: "usd",
    ...(t.intro ? { introPrice: t.intro, introTerms: "首月优惠仅限新客第一次购买，之后按 $" + t.amount + "/月 续费，随时可取消" } : {}),
    monthlyQuota: t.quota || null,
    credits: t.credits || null,
    validity: t.period === "once" ? "次数永不过期" : "当月有效，次月重置",
    entitlements: t.period === "once"
      ? ["60 次生成（每次 4 张设计图）", "次数永不过期", "每张图可下载 PNG"]
      : [`${t.quota} 次生成/月（每次 4 张设计图）`, "每张图可下载 PNG", "生成记录私密保存"],
    checkout: `/api/pay/checkout?plan=${id}`,
  }));
  return json({
    provider: "stripe",
    mode,
    publicSalesAllowed: env.PUBLIC_SALES_ALLOWED === "true",
    project: env.SHIPSITE_PROJECT_ID || null,
    free: { anonDaily: ANON_DAILY, memberMonthly: MEMBER_FREE_MONTHLY, perGeneration: 4 },
    entryOffer: { id: "standard", tierId: "standard", introPrice: TIERS.standard.intro, regularPrice: TIERS.standard.amount, terms: "首月 $5.99，之后 $11.99/月，随时可取消", href: "/api/pay/checkout?plan=standard" },
    plans,
  });
}

const priceFor = (env, id) => {
  const tier = TIERS[id];
  if (!tier) fail(400, "unknown_plan");
  if (env.PUBLIC_SALES_ALLOWED !== "true") fail(403, "sales_paused");
  const map = Object.fromEntries((env.STRIPE_PRICE_IDS || "").split(",").filter(Boolean).map((p) => p.split("=")).filter((p) => p.length === 2));
  if (map[id]) return { price: map[id] };
  const base = {
    currency: "usd",
    unit_amount: cents(tier.amount),
    product_data: { name: `AI 纹身生成 ${tName(id)}`, metadata: { shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", shipsite_tier_id: id } },
  };
  if (tier.period === "once") return { price_data: base };
  return { price_data: { ...base, recurring: { interval: tier.period } } };
};
const tName = (id) => ({ standard: "标准 · 月付", standard_yearly: "标准 · 年付", pro: "专业 · 月付", pro_yearly: "专业 · 年付", credits_60: "次数包 · 60 次" }[id] || id);

// First-period intro price ($5.99) the contract's own way: a coupon limited to a customer's
// first purchase, applied to checkout. Its promotion code id is cached in app_settings per mode.
async function introPromo(env) {
  const mode = liveKey(keyOf(env)) ? "live" : "test";
  const cacheKey = `stripe_intro_promo_${mode}`;
  try {
    const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?").bind(cacheKey).first();
    if (row?.value) return row.value;
  } catch { /* table missing yet: fall through and create */ }
  const coupon = await stripe(env, "POST", "/coupons", { amount_off: cents(TIERS.standard.amount - TIERS.standard.intro), currency: "usd", duration: "once", name: "新客首月 $" + TIERS.standard.intro.toFixed(2) });
  if (!ok(coupon)) return null;
  const promo = await stripe(env, "POST", "/promotion_codes", { coupon: coupon.data.id, active: "true", "restrictions[first_time_transaction]": "true" });
  if (!ok(promo)) return null;
  try {
    await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(cacheKey, promo.data.id).run();
  } catch { /* cache only */ }
  return promo.data.id;
}

export async function payCheckout(request, env, ctx) {
  const body = await readJson(request).catch(() => ({}));
  const urlParam = new URL(request.url).searchParams.get("plan");
  const id = String(body?.plan || urlParam || "").replace(/[^a-z0-9_]/gi, "");
  const tier = TIERS[id];
  if (!tier) fail(400, "unknown_plan");
  const key = keyOf(env);
  // Checkout stays closed while public sales are paused or Stripe is not wired:
  // the funnel link sends the visitor back to the pricing page with an honest
  // status line there, never raw JSON on a backend address.
  if (env.PUBLIC_SALES_ALLOWED !== "true" || !key) {
    return new Response(null, {
      status: 303,
      headers: { location: new URL("/pricing/?checkout=unavailable", request.url).toString() },
    });
  }
  const who = await visitorOf(request, env);
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const orderId = "ord_" + hex(8);
  await env.DB.prepare(
    "INSERT INTO orders (id, user_id, project_id, store_id, tier_id, period, amount_usd, currency, status, provider, provider_session_id, provider_order_id, created_at) VALUES (?, ?, ?, '', ?, ?, ?, 'usd', 'pending', 'stripe', '', '', ?)"
  ).bind(orderId, who.userId, env.SHIPSITE_PROJECT_ID || "", id, tier.period, tier.intro ? tier.intro : tier.amount, now()).run();
  const line = priceFor(env, id);
  const form = {
    mode: tier.period === "once" ? "payment" : "subscription",
    "line_items[0][quantity]": "1",
    success_url: `${origin}/pricing/?checkout=success&order=${orderId}`,
    cancel_url: `${origin}/pricing/?checkout=cancelled&order=${orderId}`,
    client_reference_id: orderId,
    "metadata[order_id]": orderId,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "metadata[shipsite_tier_id]": id,
  };
  if (line.price) form["line_items[0][price]"] = line.price;
  else {
    form["line_items[0][price_data][currency]"] = line.price_data.currency;
    form["line_items[0][price_data][unit_amount]"] = String(line.price_data.unit_amount);
    form["line_items[0][price_data][product_data][name]"] = line.price_data.product_data.name;
    form["line_items[0][price_data][product_data][metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID || "";
    form["line_items[0][price_data][product_data][metadata][shipsite_tier_id]"] = id;
    if (line.price_data.recurring) form["line_items[0][price_data][recurring][interval]"] = line.price_data.recurring.interval;
  }
  if (tier.period === "subscription" || SUBS.includes(id)) {
    form["subscription_data[metadata][order_id]"] = orderId;
    form["subscription_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID || "";
    form["subscription_data[metadata][shipsite_tier_id]"] = id;
  } else {
    form["payment_intent_data[metadata][order_id]"] = orderId;
    form["payment_intent_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID || "";
    form["payment_intent_data[metadata][shipsite_tier_id]"] = id;
  }
  // Intro price only where the contract defines one, restricted to first-time customers.
  if (tier.intro) {
    const promo = await introPromo(env);
    if (!promo) fail(503, "intro_unavailable");
    form["discounts[0][promotion_code]"] = promo;
  }
  const created = await stripe(env, "POST", "/checkout/sessions", form);
  if (!ok(created)) fail(502, "checkout_failed");
  const session = created.data;
  await env.DB.prepare("UPDATE orders SET provider_session_id = ?, status = 'created' WHERE id = ? AND status = 'pending'").bind(session.id, orderId).run();
  report(env, "checkout_started", { product: id, offer: id, tier: id, period: tier.period, amount_usd: tier.intro || tier.amount, provider: "stripe", mode: liveKey(key) ? "live" : "test", order_id: await digest(orderId) });
  const res = json({ url: session.url, orderId, order: orderId }, 200);
  if (who.anonCookie) res.headers.append("set-cookie", who.anonCookie);
  return res;
}

// Atomic, idempotent grant. Orders.status pending/created -> settled happens exactly once;
// the loser of the race (webhook vs. return refresh) finds zero changed rows and does nothing.
async function settleOrder(env, order, providerRef, ctx) {
  const upd = await env.DB.prepare("UPDATE orders SET status = 'settled', provider_order_id = COALESCE(NULLIF(?, ''), provider_order_id) WHERE id = ? AND status IN ('pending','created')")
    .bind(providerRef || "", order.id).run();
  if (!upd.meta.changes) return { granted: false, already: true };
  const tier = TIERS[order.tier_id];
  if (!tier) return { granted: false };
  const periodEnd = (iso) => iso;
  if (tier.period === "once") {
    await env.DB.prepare(
      "INSERT INTO plans (user_id, tier_id, period, status, provider, subscription_id, current_period_end, credits_total, credits_used, credits_reset_at, pack_credits, updated_at) VALUES (?, 'credits_60', 'once', 'active', 'stripe', '', NULL, 0, 0, NULL, ?, ?) " +
      "ON CONFLICT(user_id) DO UPDATE SET pack_credits = plans.pack_credits + excluded.pack_credits, provider = 'stripe', updated_at = excluded.updated_at"
    ).bind(order.user_id, tier.credits, now()).run();
  } else {
    const end = new Date(Date.now() + (tier.period === "year" ? 365 : 30) * 86400000).toISOString();
    await env.DB.prepare(
      "INSERT INTO plans (user_id, tier_id, period, status, provider, subscription_id, current_period_end, credits_total, credits_used, credits_reset_at, pack_credits, updated_at) VALUES (?, ?, ?, 'active', 'stripe', ?, ?, ?, 0, ?, COALESCE((SELECT pack_credits FROM plans WHERE user_id = ?), 0), ?) " +
      "ON CONFLICT(user_id) DO UPDATE SET tier_id = excluded.tier_id, period = excluded.period, status = 'active', provider = 'stripe', subscription_id = excluded.subscription_id, current_period_end = excluded.current_period_end, credits_total = excluded.credits_total, credits_used = 0, credits_reset_at = excluded.credits_reset_at, updated_at = excluded.updated_at"
    ).bind(order.user_id, order.tier_id, tier.period, periodEnd(providerRef && providerRef.startsWith("sub_") ? providerRef : ""), end, tier.quota, end, order.user_id, now()).run();
  }
  report(env, "purchase", { product: order.tier_id, offer: order.tier_id, tier: order.tier_id, amount_usd: order.amount_usd, provider: "stripe", order_id: await digest(order.id) });
  return { granted: true };
}

export async function payRefresh(request, env, ctx) {
  const body = await readJson(request).catch(() => ({}));
  const orderId = String(body?.order || new URL(request.url).searchParams.get("order") || "").replace(/[^a-z0-9_]/gi, "");
  if (!orderId) fail(400, "missing_order");
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order || !order.provider_session_id) fail(404, "order_not_found");
  const who = await visitorOf(request, env);
  if (order.user_id !== who.userId) {
    // A settled order may be read by its buyer only; an unsettled one binds to the visitor
    // that opened checkout, so a returning guest session sees its own purchase.
    if (order.status === "settled") fail(403, "not_your_order");
    // An unsettled order may still bind to the requesting visitor (a guest who bought, then
    // signs in or returns on another cookie): the order id itself is the secret and the
    // grant settles exactly once.
    const bound = await env.DB.prepare("UPDATE orders SET user_id = ? WHERE id = ? AND status IN ('pending','created')").bind(who.userId, orderId).run();
    if (!bound.meta.changes) fail(403, "not_your_order");
    order.user_id = who.userId;
  }
  if (order.status === "settled") return json({ ok: true, settled: true, tier: order.tier_id });
  const session = await stripe(env, "GET", `/checkout/sessions/${order.provider_session_id}`);
  if (!ok(session)) fail(502, "provider_unavailable");
  const s = session.data;
  if ((s.client_reference_id || "") !== orderId || (s.metadata?.shipsite_project_id || "") !== (env.SHIPSITE_PROJECT_ID || "")) fail(400, "order_mismatch");
  if (s.payment_status !== "paid" || !s.status || s.status === "expired") return json({ ok: true, settled: false, state: s.status, payment: s.payment_status });
  const paid = typeof s.amount_total === "number" ? s.amount_total : null;
  if (paid !== null && paid !== cents(order.amount_usd)) fail(400, "amount_mismatch");
  const ref = s.subscription || s.payment_intent || "";
  await settleOrder(env, order, ref, ctx);
  return json({ ok: true, settled: true, tier: order.tier_id });
}

export async function payPortal(request, env, ctx) {
  const session = await requireUser(request, env);
  const plan = await env.DB.prepare("SELECT * FROM plans WHERE user_id = ? AND subscription_id LIKE 'sub_%' AND status = 'active'").bind(session.userId).first();
  if (!plan) fail(404, "no_subscription");
  const sub = await stripe(env, "GET", `/subscriptions/${plan.subscription_id}`);
  if (!ok(sub)) fail(502, "provider_unavailable");
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const portal = await stripe(env, "POST", "/billing_portal/sessions", { customer: sub.data.customer, return_url: `${origin}/pricing/?portal=return` });
  if (!ok(portal)) fail(502, "portal_failed");
  return json({ url: portal.data.url });
}

async function verifyStripe(payload, sig, secret) {
  const parts = String(sig || "").split(",").map((p) => p.split("="));
  const t = parts.find((p) => p[0] === "t")?.[1];
  const keys = parts.filter((p) => p[0] === "v1").map((p) => p[1]);
  if (!t || !keys.length) throw new Error("bad_signature");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${payload}`));
  const hexMac = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  for (const k of keys) {
    if (k.length !== hexMac.length) continue;
    let diff = 0;
    for (let i = 0; i < hexMac.length; i++) diff |= k.charCodeAt(i) ^ hexMac.charCodeAt(i);
    if (!diff) return;
  }
  throw new Error("bad_signature");
}

const recordWebhook = async (env, provider, orderId, kind, tierId, amount) => {
  const ins = await env.DB.prepare("INSERT OR IGNORE INTO webhook_events (provider, order_id, event_kind, tier_id, amount_usd, payload, created_at) VALUES (?, ?, ?, ?, ?, '{}', ?)")
    .bind(provider, orderId, kind, tierId || null, amount ?? null, now()).run();
  return ins.meta.changes > 0;
};

export async function payWebhook(request, env, ctx) {
  const key = keyOf(env);
  if (!key) return json({ received: true });
  const payload = await request.text();
  try { await verifyStripe(payload, request.headers.get("stripe-signature"), key); } catch { fail(400, "invalid_signature"); }
  let event;
  try { event = JSON.parse(payload); } catch { fail(400, "invalid_payload"); }
  const type = event?.type || "";
  const obj = event?.data?.object || {};
  const envProject = env.SHIPSITE_PROJECT_ID || "";
  const projectOf = (o) => o?.metadata?.shipsite_project_id || "";
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    const orderId = obj.client_reference_id || obj.metadata?.order_id || "";
    if (!orderId || projectOf(obj) !== envProject) return json({ received: true });
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
    if (!order || order.provider_session_id !== obj.id) return json({ received: true });
    if (obj.payment_status && obj.payment_status !== "paid") return json({ received: true });
    const fresh = { ...order };
    if (await recordWebhook(env, "stripe", orderId, "checkout_completed", order.tier_id, order.amount_usd)) await settleOrder(env, fresh, obj.subscription || obj.payment_intent || "", ctx);
    return json({ received: true });
  }
  if (type === "invoice.paid") {
    const subId = obj.subscription || "";
    if (!subId) return json({ received: true });
    const order = await env.DB.prepare("SELECT * FROM orders WHERE provider_order_id = ? AND status = 'settled' LIMIT 1").bind(subId).first();
    if (!order) return json({ received: true });
    if ((obj.billing_reason || "") === "subscription_create") return json({ received: true });
    const tier = TIERS[order.tier_id];
    if (!tier || tier.period === "once") return json({ received: true });
    if (!(await recordWebhook(env, "stripe", order.id, "renewal:" + (obj.id || ""), order.tier_id, (obj.amount_paid || 0) / 100))) return json({ received: true });
    const end = obj.lines?.data?.[0]?.period?.end ? new Date(obj.lines.data[0].period.end * 1000).toISOString() : new Date(Date.now() + (tier.period === "year" ? 365 : 30) * 86400000).toISOString();
    await env.DB.prepare("UPDATE plans SET status = 'active', credits_total = ?, credits_used = 0, credits_reset_at = ?, current_period_end = ?, updated_at = ? WHERE user_id = ? AND subscription_id = ?")
      .bind(tier.quota, end, end, now(), order.user_id, subId).run();
    return json({ received: true });
  }
  if (type === "customer.subscription.deleted") {
    const subId = obj.id || "";
    if (!subId) return json({ received: true });
    const order = await env.DB.prepare("SELECT * FROM orders WHERE provider_order_id = ? AND status = 'settled' LIMIT 1").bind(subId).first();
    if (!order) return json({ received: true });
    if (!(await recordWebhook(env, "stripe", order.id, "subscription_deleted", order.tier_id, null))) return json({ received: true });
    await env.DB.prepare("UPDATE plans SET status = 'canceled', updated_at = ? WHERE user_id = ? AND subscription_id = ?").bind(now(), order.user_id, subId).run();
    return json({ received: true });
  }
  if (type === "charge.refunded") {
    const intentId = obj.payment_intent || "";
    const orderId = obj.metadata?.order_id || "";
    const refundId = obj.refunds?.data?.length ? obj.refunds.data[obj.refunds.data.length - 1].id : intentId;
    const order = orderId
      ? await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND status = 'settled'").bind(orderId).first()
      : await env.DB.prepare("SELECT * FROM orders WHERE provider_order_id = ? AND status = 'settled' LIMIT 1").bind(intentId).first();
    if (!order || (order.project_id || "") !== envProject) return json({ received: true });
    if (!(await recordWebhook(env, "stripe", order.id, "refund:" + refundId, order.tier_id, (obj.amount_refunded || 0) / 100))) return json({ received: true });
    const tier = TIERS[order.tier_id];
    if (tier?.period === "once") {
      await env.DB.prepare("UPDATE plans SET pack_credits = MAX(0, pack_credits - ?), updated_at = ? WHERE user_id = ?").bind(tier.credits, now(), order.user_id).run();
    } else {
      await env.DB.prepare("UPDATE plans SET status = 'refunded', updated_at = ? WHERE user_id = ? AND subscription_id = ?", ).bind(now(), order.user_id, order.provider_order_id || "").run();
    }
    await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE id = ?").bind(order.id).run();
    report(env, "refund", { product: order.tier_id, tier: order.tier_id, amount_usd: (obj.amount_refunded || 0) / 100, provider: "stripe", order_id: await digest(order.id) });
    return json({ received: true });
  }
  return json({ received: true });
}
