// AI 纹身生成 参考 Tat Ink: Stripe payments (backend-contract.md, Monetization Contract). Paid tiers only:
// pro and studio per month or year, and the 40 / 160 generation packs. The free tier is never sold.
import { json, fail, readJson, requireUser, getSession, hex, now } from "./util.mjs";

export const TIERS = {
  pro_month: { tier: "pro", period: "month", amount: 9.99, credits: 150, intro: 4.99, name: "专业版" },
  pro_year: { tier: "pro", period: "year", amount: 99.99, credits: 150, name: "专业版 年付" },
  studio_month: { tier: "studio", period: "month", amount: 19.99, credits: 400, name: "工作室版" },
  studio_year: { tier: "studio", period: "year", amount: 199.99, credits: 400, name: "工作室版 年付" },
  pack_40: { tier: "pack", period: "once", amount: 6.99, credits: 40, name: "40 次出图包" },
  pack_160: { tier: "pack", period: "once", amount: 19.99, credits: 160, name: "160 次出图包" },
};

const keyOf = (env) => env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : (env.PAYMENT_TEST_SECRET_KEY || env.PAYMENT_SECRET_KEY);
const liveKey = (key) => /^(sk|rk)_live_/.test(key || "");
const stripe = async (env, method, path, form) => {
  const key = keyOf(env);
  if (!key) fail(503, "payment_not_connected");
  const res = await fetch(`https://api.stripe.com/v1${path}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" }, body: form ? new URLSearchParams(form).toString() : undefined, signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  return { res, data };
};

export async function payStatus(env) {
  const key = keyOf(env);
  const bound = Boolean(key);
  const priceIds = (env.STRIPE_PRICE_IDS ? env.STRIPE_PRICE_IDS.split(",") : []).filter(Boolean);
  return json({ keysBound: bound, mode: !bound ? "setup" : liveKey(key) ? "live" : "test", ready: bound && env.PUBLIC_SALES_ALLOWED === "true", publicSalesAllowed: env.PUBLIC_SALES_ALLOWED === "true", provider: "stripe", project: env.SHIPSITE_PROJECT_ID || null, products: priceIds, tiers: Object.fromEntries(Object.entries(TIERS).map(([id, t]) => [id, { tier: t.tier, period: t.period, amount: t.amount }])) });
}

const priceFor = (env, id) => {
  const tier = TIERS[id];
  if (!tier) fail(400, "unknown_plan");
  if (env.PUBLIC_SALES_ALLOWED !== "true") fail(403, "sales_paused");
  const map = Object.fromEntries((env.STRIPE_PRICE_IDS || "").split(",").filter(Boolean).map((p) => p.split("=")).filter((p) => p.length === 2));
  if (map[id]) return { price: map[id] };
  // No stored price for this tier: inline price data keeps this project's metadata on the product it creates.
  return { price_data: { currency: "usd", unit_amount: Math.round(tier.amount * 100), product_data: { metadata: { shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", shipsite_tier_id: id } }, ...(tier.period === "recurring" ? {} : {}) , recurring: tier.period === "once" ? undefined : { interval: tier.period } } };
};

async function stripeCustomerId(env, session) {
  const existing = await env.DB.prepare("SELECT provider, subscription_id FROM plans WHERE user_id = ?").bind(session.userId).first();
  return existing?.provider === "stripe" && existing.subscription_id ? { metadata: {} } : { metadata: {} };
}

export async function payCheckout(request, env, ctx) {
  const session = await requireUser(request, env);
  const key = keyOf(env);
  if (!key) fail(503, "payment_not_connected");
  const body = await readJson(request);
  const id = String(body.plan || body.tier_id || "").replace(/[^a-z0-9_]/gi, "");
  const tier = TIERS[id];
  if (!tier) fail(400, "unknown_plan");
  if (env.PUBLIC_SALES_ALLOWED !== "true") fail(403, "sales_paused");
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const orderId = "ord_" + hex(8);
  const orderKey = hex(16);
  const line = priceFor(env, id);
  const form = {
    mode: tier.period === "once" ? "payment" : "subscription",
    "line_items[0][quantity]": "1",
    success_url: `${origin}/pricing/?checkout=success&order=${orderKey}`,
    cancel_url: `${origin}/pricing/?checkout=cancelled&order=${orderKey}`,
    client_reference_id: orderId,
    "metadata[order_id]": orderId,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "metadata[shipsite_tier_id]": id,
    "subscription_data[metadata][order_id]": orderId,
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "subscription_data[metadata][shipsite_tier_id]": id,
    "payment_intent_data[metadata][order_id]": orderId,
    "payment_intent_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "payment_intent_data[metadata][shipsite_tier_id]": id,
  };
  if (line.price) form["line_items[0][price]"] = line.price;
  else {
    form["line_items[0][price_data][currency]"] = "usd";
    form["line_items[0][price_data][unit_amount]"] = String(Math.round(tier.amount * 100));
    form["line_items[0][price_data][product_data][name]"] = tier.name;
    form["line_items[0][price_data][product_data][metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID || "";
    form["line_items[0][price_data][product_data][metadata][shipsite_tier_id]"] = id;
    if (tier.period !== "once") {
      form["line_items[0][price_data][recurring][interval]"] = tier.period;
      // The first-period intro price (pro month) is a coupon for one billing period, first purchase only.
      if (tier.intro) {
        const coupon = await stripe(env, "POST", "/v1/coupons", { duration: "once", "amount_off": Math.round((tier.amount - tier.intro) * 100), currency: "usd", name: `${tier.name} 首月价`, duration_in_months: "1", "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "" });
        if (coupon.res.ok) {
          const promo = await stripe(env, "POST", "/v1/promotion_codes", { coupon: coupon.data.id, max_redemptions: "1", "restrictions[first_time_transaction]": "true", "restrictions[minimum_amount_currency]": "usd", "metadata[order_id]": orderId });
          if (promo.res.ok) form["discounts[0][promotion_code]"] = promo.data.id;
          else await stripe(env, "DELETE", `/v1/coupons/${coupon.data.id}`);
        }
      }
    }
  }
  const { res, data } = await stripe(env, "POST", "/v1/checkout/sessions", form);
  if (!res.ok) fail(502, "checkout_failed");
  const orderHash = await shaShort(orderId);
  await env.DB.prepare("INSERT INTO orders (id, user_id, project_id, store_id, tier_id, period, amount_usd, currency, status, provider, provider_session_id, created_at) VALUES (?, ?, ?, '', ?, ?, ?, 'usd', 'pending', 'stripe', ?, ?)")
    .bind(orderId, session.userId, env.SHIPSITE_PROJECT_ID || "", id, tier.period, tier.amount, data.id, now()).run();
  if (ctx?.waitUntil) ctx.waitUntil(report(env, "checkout_started", { order: orderHash, tier: id, amount_usd: tier.amount }));
  return json({ url: data.url, order: orderKey }, 201, { "set-cookie": `ss_order=${orderId}.${orderKey}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400` });
}

export async function payPortal(request, env) {
  const session = await requireUser(request, env);
  const plan = await env.DB.prepare("SELECT provider, subscription_id FROM plans WHERE user_id = ?").bind(session.userId).first();
  if (!plan?.subscription_id) fail(404, "no_subscription");
  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const customer = await stripe(env, "GET", `/v1/subscriptions/${plan.subscription_id}`);
  if (!customer.res.ok) fail(502, "portal_failed");
  const { res, data } = await stripe(env, "POST", "/v1/billing_portal/sessions", { customer: customer.data.customer, return_url: `${origin}/pricing/` });
  if (!res.ok) fail(502, "portal_failed");
  return json({ url: data.url });
}

async function shaShort(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join(""); }

async function settle(env, session) {
  const order = await env.DB.prepare("SELECT o.id, o.status, o.tier_id, o.amount_usd, o.provider_session_id FROM orders o WHERE o.user_id = ? AND o.status = 'pending' ORDER BY o.created_at DESC LIMIT 1").bind(session.userId).first();
  if (!order) return null;
  const { res, data } = await stripe(env, "GET", `/v1/checkout/sessions/${order.provider_session_id}`);
  if (!res.ok || data.metadata?.order_id !== order.id || data.metadata?.shipsite_project_id !== (env.SHIPSITE_PROJECT_ID || "") || data.metadata?.shipsite_tier_id !== order.tier_id) return order.id;
  if (data.payment_status !== "paid" && data.payment_status !== "no_payment_required") return order.id;
  const amount = data.amount_total / 100;
  await applyGrant(env, order, data, liveKey(keyOf(env)) ? "live" : "test", amount);
  return order.id;
}

export async function payRefresh(request, env) {
  const session = await getSession(request, env);
  if (!session) fail(401, "auth_required");
  if (!keyOf(env)) fail(503, "payment_not_connected");
  const id = await settle(env, session);
  return json({ refreshed: Boolean(id), order: id });
}

async function applyGrant(env, order, data, mode, amountUsd) {
  const tier = TIERS[order.tier_id];
  if (!tier) return;
  if (data.customer) await env.DB.prepare("UPDATE plans SET subscription_id = COALESCE(subscription_id, ?) WHERE user_id = ?").bind(data.subscription || data.customer, order.user_id).run();
  if (tier.period === "once") {
    await env.DB.prepare("INSERT INTO plans (user_id, tier_id, period, status, provider, pack_credits, credits_total, updated_at) VALUES (?, 'free', 'none', 'active', 'stripe', ?, 0, ?) ON CONFLICT(user_id) DO UPDATE SET pack_credits = COALESCE(pack_credits, 0) + excluded.pack_credits, updated_at = excluded.updated_at")
      .bind(order.user_id, tier.credits, now()).run();
  } else {
    await env.DB.prepare("INSERT INTO plans (user_id, tier_id, period, status, provider, subscription_id, credits_total, credits_used, credits_reset_at, current_period_end, updated_at) VALUES (?, ?, ?, 'active', 'stripe', ?, ?, 0, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier_id = excluded.tier_id, period = excluded.period, status = 'active', provider = 'stripe', subscription_id = excluded.subscription_id, credits_total = excluded.credits_total, credits_used = 0, credits_reset_at = excluded.credits_at ?? excluded.credits_reset_at, current_period_end = excluded.current_period_end, updated_at = excluded.updated_at")
      .bind(order.user_id, tier.tier, tier.period, data.subscription || null, tier.credits, now(), data.expires_at ? new Date(data.expires_at * 1000).toISOString() : null, now()).run();
  }
  await env.DB.prepare("UPDATE orders SET status = 'paid', provider_order_id = COALESCE(?, provider_order_id) WHERE id = ?").bind(data.id, order.id).run();
  if (ctxOf(data)) { /* no-op */ }
  const digest = await shaShort(order.id);
  await report(env, "purchase", { provider: "stripe", order: digest, tier: order.tier_id, amount_usd: amountUsd, mode });
}
function ctxOf() { return false; }

export async function payWebhook(request, env, ctx) {
  const key = keyOf(env);
  if (!key) fail(503, "payment_not_connected");
  const secret = env.SHIPSITE_ENVIRONMENT === "production" ? env.STRIPE_WEBHOOK_SECRET : (env.STRIPE_TEST_WEBHOOK_SECRET || env.STRIPE_WEBHOOK_SECRET);
  const payload = await request.text();
  const sig = request.headers.get("stripe-signature") || "";
  let event;
  try { event = await verifyStripe(payload, sig, secret); } catch { fail(400, "invalid_signature"); }
  if (!event) fail(400, "invalid_signature");
  const type = event.type || "";
  const object = event.data?.object || {};
  const relevant = ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "charge.refunded"];
  if (!relevant.includes(type)) return json({ received: true, ignored: true });
  const meta = object.metadata || object.subscription_details?.metadata || {};
  const orderId = meta.order_id || object.client_reference_id || "";
  if (!orderId) return json({ received: true, ignored: true });
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order || order.project_id !== (env.SHIPSITE_PROJECT_ID || "") || (meta.shipsite_tier_id && meta.shipsites_tier_id !== undefined && meta.shipsites_tier_id !== order.tier_id && meta.shipsites_tier_id)) return json({ received: true, ignored: "unrelated" });
  if (!order) return json({ received: true, ignored: "unrelated" });
  if (type === "checkout.session.completed") {
    if (order.status === "pending" && (object.payment_status === "paid" || object.payment_status === "no_payment_required")) {
      if (await grantOrder(env, orderId, liveKey(key) ? "live" : "test")) {
        await env.DB.prepare("INSERT OR IGNORE INTO webhook_events (provider, order_id, event_kind, tier_id, amount_usd, payload, created_at) VALUES ('stripe', ?, 'purchase', ?, ?, ?, ?)").bind(orderId, order.tier_id, (object.amount_total || 0) / 100, payload.slice(0, 20000), now()).run();
        await applyGrant(env, order, object, liveKey(key) ? "live" : "test", (object.amount_total || 0) / 100);
      }
    }
    return json({ received: true });
  }
  if (type === "customer.subscription.deleted" || object.status === "canceled" || object.cancel_at_period_end === true && type === "customer.subscription.updated") {
    await env.DB.prepare("UPDATE plans SET status = 'canceled' WHERE subscription_id = ?").bind(object.id).run();
    return json({ received: true });
  }
  if (type === "customer.subscription.updated" && object.status === "active") {
    await env.DB.prepare("UPDATE plans SET status = 'active', current_period_end = ? WHERE subscription_id = ?").bind(object.current_period_end ? new Date(object.current_period_end * 1000).toISOString() : null, object.id).run();
    return json({ received: true });
  }
  if (type === "invoice.paid" && object.subscription) {
    await env.DB.prepare("UPDATE plans SET credits_used = 0, credits_reset_at = ? WHERE subscription_id = ?").bind(now(), object.subscription).run();
    return json({ received: true });
  }
  if (type === "charge.refunded") {
    const refundId = object.id || event.request?.id;
    const inserted = await env.DB.prepare("INSERT OR IGNORE INTO webhook_events (provider, order_id, event_kind, tier_id, amount_usd, payload, created_at) VALUES ('stripe', ?, 'refund', ?, ?, ?, ?)").bind(orderId, order.tier_id, (object.amount_refunded || 0) / 100, payload.slice(0, 20000), now()).run();
    if (inserted.meta.changes) {
      await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE id = ?").bind(orderId).run();
      await report(env, "refund", { provider: "stripe", order: await shaShort(orderId), tier: order.tier_id, amount_usd: (object.amount_refunded || 0) / 100 });
    }
    return json({ received: true });
  }
  return json({ received: true });
}

// Stripe signature check (tolerance 5 minutes), Web Crypto only.
async function verifyStripe(payload, header, secret) {
  if (!secret || !header) return null;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).filter((p) => p.length === 2));
  const t = parts.t, v1 = parts.v1;
  if (!t || !v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const mac = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`))), (b) => b.toString(16).padStart(2, "0")).join("");
  if (mac !== v1.trim()) return null;
  return JSON.parse(payload);
}
