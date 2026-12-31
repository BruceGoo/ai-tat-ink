// AI 纹身生成 参考 Tat Ink: the Worker's API (backend-contract.md): Google sign-in, the
// buyer's design library, the contact form and payments (./pay.mjs). Generation
// happens on the visitor's device (backend-contract.md: no generation API routes).
import { payStatus, payPlan, payCheckout, payPortal, payWebhook, payRefresh, TIERS } from "./pay.mjs";

import { json, hex, sha, HttpError, fail, readJson } from "./util.mjs";
export { json, hex, sha, HttpError, fail, readJson } from "./util.mjs";
export function siteOrigin(request, env) { return env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin; }
const acceptsHtml = (request) => /text\/html/i.test(request.headers.get("accept") || "");

import { getSession, requireUser, cookiesOf, now, SESSION_COOKIE } from "./util.mjs";
export { getSession, requireUser } from "./util.mjs";
// ---- session ----
export async function createSession(env, userId, days = 30) {
  const token = hex(32);
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()).run();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha(token), userId, new Date(Date.now() + days * 86400000).toISOString()).run();
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${days * 86400}`;
}

// ---- auth: Google sign-in; degrades as the contract says, never 503 ----
const authConfigured = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
async function authConfig(env) { return json({ sign_in_ready: authConfigured(env), methods: authConfigured(env) ? ["google"] : [] }); }
async function authStart(request, env) {
  const back = new URL(request.url).searchParams.get("back") || "/";
  const returnTo = back.startsWith("/") && !back.startsWith("//") ? back : "/";
  if (!authConfigured(env)) {
    if (acceptsHtml(request)) return Response.redirect(new URL("/?sign_in=unavailable", siteOrigin(request, env)).toString(), 302);
    return json({ error: "sign_in_not_configured" }, 409);
  }
  const state = hex(16);
  const verifier = hex(32);
  const challenge = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'oauth_state', ?)").bind("state_" + (await sha(state)), new Date(Date.now() + 600000).toISOString()).run();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: new URL("/api/auth/google/callback", siteOrigin(request, env)).toString(), response_type: "code", scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", login_hint: "" }).toString();
  url.searchParams.delete("login_hint");
  return new Response(null, { status: 302, headers: { location: url.toString(), "set-cookie": `ss_oauth=${state}.${verifier}.${encodeURIComponent(returnTo)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`, "cache-control": "no-store" } });
}
async function authCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const cookie = cookiesOf(request).ss_oauth || "";
  const [cookieState, verifier, returnTo] = cookie.split(".");
  const back = returnTo && returnTo.startsWith("%2F") ? decodeURIComponent(returnTo) : "/";
  if (!authConfigured(env)) return json({ error: "sign_in_not_configured" }, 409);
  if (!/^[a-f0-9]{32}$/.test(state) || !code || cookieState !== state || !verifier) return fail(400, "oauth_state_mismatch");
  const used = await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ? AND user_id = 'oauth_state'").bind("state_" + (await sha(state))).run();
  if (!used.meta.changes) return fail(400, "oauth_state_mismatch");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: new URL("/api/auth/google/callback", siteOrigin(request, env)).toString(), grant_type: "authorization_code", code_verifier: verifier }),
  });
  if (!tokenRes.ok) return fail(502, "oauth_token_failed");
  const tokens = await tokenRes.json();
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` } });
  if (!info.ok) return fail(502, "oauth_userinfo_failed");
  const profile = await info.json();
  const email = String(profile.email || "").toLowerCase();
  const sub = String(profile.sub || "");
  if (profile.email_verified !== true || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, "email_not_verified");
  if (!sub) return fail(502, "oauth_userinfo_failed");
  await env.DB.prepare("INSERT INTO users (id, email, provider, provider_account_id) VALUES (?, ?, 'google', ?) ON CONFLICT(email) DO UPDATE SET provider_account_id = excluded.provider_account_id").bind("usr_" + hex(8), email, sub).run();
  const user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  const cookieHeader = await createSession(env, user.id);
  return new Response(null, { status: 302, headers: { location: new URL(back, siteOrigin(request, env)).toString(), "set-cookie": [cookieHeader, "shipsite_session_hint=1; Path=/; Secure; SameSite=Lax; Max-Age=2592000", "ss_oauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"], "cache-control": "no-store" } });
}
async function authSession(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ user: null });
  const plan = await env.DB.prepare("SELECT tier_id, period, status, credits_total, credits_used, pack_credits, current_period_end FROM plans WHERE user_id = ?").bind(session.userId).first();
  return json({ user: { email: session.email }, plan: plan || { tier_id: "free", period: "none", status: "active", credits_total: 0, credits_used: 0, pack_credits: 0, current_period_end: null } });
}
async function authMe(request, env) {
  // The header's account area asks this on every load: the signed-in profile,
  // the plan tier, and whether that plan is a running month/year subscription.
  // 401 without a session — the client only asks while a readable
  // shipsite_session_hint cookie says a session is stored.
  const session = await getSession(request, env);
  if (!session) return json({ error: "unauthorized" }, 401);
  const plan = await env.DB.prepare("SELECT tier_id, period, status, current_period_end FROM plans WHERE user_id = ?").bind(session.userId).first();
  const active = Boolean(plan && plan.status === "active");
  const subscription = Boolean(active && (plan.period === "month" || plan.period === "year") && plan.current_period_end && plan.current_period_end > now());
  return json({ signedIn: true, user: { email: session.email, name: null, picture: null }, plan: active ? String(plan.tier_id || "free") : "free", subscription });
}
async function authLogout(request, env) {
  const token = cookiesOf(request)[SESSION_COOKIE];
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha(token)).run();
  return json({ ok: true }, 200, { "set-cookie": [`${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`, `shipsite_session_hint=; Path=/; Secure; SameSite=Lax; Max-Age=0`] });
}

// ---- designs: the buyer's saved history (the visitor's own device-drawn PNGs in R2, 7 days; metadata in D1, owner only) ----
async function listDesigns(request, env) {
  const session = await requireUser(request, env);
  const { results } = await env.DB.prepare("SELECT id, prompt, style, placement, tier, image_url, created_at FROM designs WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at DESC LIMIT 100").bind(session.userId, now()).all();
  return json({ designs: results || [] });
}
async function saveDesign(request, env) {
  const session = await requireUser(request, env);
  const body = await readJson(request);
  const prompt = String(body.prompt || "").trim().slice(0, 500);
  const style = String(body.style || "").slice(0, 40);
  const placement = String(body.placement || "").slice(0, 40);
  const imageUrl = String(body.image_url || "");
  if (!prompt || imageUrl.length > 1000) fail(400, "invalid_design");
  const owned = imageUrl ? await env.DB.prepare("SELECT id, prompt, style, placement, tier, image_url, created_at FROM designs WHERE user_id = ? AND image_url = ?").bind(session.userId, imageUrl).first() : null;
  if (owned) return json({ design: owned });
  let r2Key = "";
  let url = imageUrl;
  // A design arrives as a same-origin PNG data URL: the Worker keeps the bytes
  // in R2 for 7 days and stores the row in D1 (owner-accounts.md).
  if (/^data:image\/png;base64,/.test(imageUrl) && env.IMAGES) {
    const id = "dsg_" + hex(8);
    r2Key = `designs/${session.userId}/${id}.png`;
    await env.IMAGES.put(r2Key, Uint8Array.from(atob(imageUrl.slice(22)), (c) => c.charCodeAt(0)).buffer, { httpMetadata: { contentType: "image/png" } });
    url = `/api/designs/${id}`;
  } else if (!/^https:\/\//.test(imageUrl)) fail(400, "invalid_design");
  const id = "dsg_" + hex(8);
  const createdAt = now();
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO designs (id, user_id, prompt, style, placement, tier, r2_key, image_url, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, session.userId, prompt, style, placement, String(body.tier || "free").slice(0, 20), r2Key, url, createdAt, r2Key ? expiresAt : null).run();
  return json({ design: { id, prompt, style, placement, tier: String(body.tier || "free"), image_url: url, created_at: createdAt } }, 201);
}
async function designFile(request, env, id) {
  const session = await requireUser(request, env);
  const row = await env.DB.prepare("SELECT r2_key FROM designs WHERE id = ? AND user_id = ?").bind(id, session.userId).first();
  if (!row?.r2_key || !env.IMAGES) fail(404, "design_not_found");
  const object = await env.IMAGES.get(row.r2_key);
  if (!object) fail(404, "design_not_found");
  return new Response(object.body, { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600", "content-disposition": `attachment; filename="${id}.png"` } });
}

// ---- contact: kept in shipsite_contact_messages, rate limited per visitor, no bot check ----
async function contact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
  let body;
  try { body = await readJson(request); } catch (e) { if (e instanceof HttpError) return json({ error: e.error }, e.status); throw e; }
  const name = String(body.name || "").trim().slice(0, 200);
  const email = String(body.email || "").trim().slice(0, 200);
  const message = String(body.message || "").trim().slice(0, 5000);
  const path = String(body.path || "/contact/");
  if (String(body.website || "")) return json({ ok: true, stored: false, reason: "spam" }); // honeypot
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid_email" }, 400);
  if (message.length < 5) return json({ error: "message_too_short" }, 400);
  const visit = request.headers.get("x-shipsite-qa-visit");
  const limitKey = visit ? "visit:" + visit.slice(0, 64) : "ip:" + (await sha(request.headers.get("cf-connecting-ip") || "unknown"));
  const since = new Date(Date.now() - 3600000).toISOString();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE created_at > ? AND json_extract(payload, '$.rate_key') = ?").bind(since, limitKey).first();
  if ((recent?.n || 0) >= 5) return json({ error: "rate_limited" }, 429);
  const id = "msg_" + hex(8);
  const payload = { name, email, message, page: path };
  try {
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)").bind(id, path, JSON.stringify(payload), now()).run();
  } catch {
    // An older table without payload room for the rate key still gets the message itself.
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)").bind(id, path, JSON.stringify({ ...payload, rate_key: limitKey }), now()).run();
  }
  return json({ ok: true, stored: true, id });
}

// The kit's session events (SiteEvents). Aggregate mode (the site's runtimePrivacy): one anonymous
// count per event, no sid kept. trial_task is server-only (trial-task.mjs writes it).
async function siteEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
  let body;
  try { body = await readJson(request); } catch (e) { if (e instanceof HttpError) return json({ error: e.error }, e.status); throw e; }
  const name = String(body?.name || "").replace(/[^a-z0-9_]/gi, "").slice(0, 64);
  if (!name) return json({ error: "bad_name" }, 400);
  if (name === "trial_task") return json({ error: "forbidden" }, 403);
  const page = String(body?.path || "/").slice(0, 200);
  const raw = body?.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const props = {};
  for (const [k, v] of Object.entries(raw).slice(0, 40)) {
    if (k === "sid" || k === "attempt_id" || k === "session_id") continue; // never retained in aggregate mode
    if (v === null || ["string", "number", "boolean"].includes(typeof v)) props[k.slice(0, 64)] = typeof v === "string" ? v.slice(0, 200) : v;
  }
  if (env.SHIPSITE_EVENT_VERSION) props.site_version_id = String(env.SHIPSITE_EVENT_VERSION).slice(0, 80);
  const id = "evt_" + hex(16);
  await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, '')")
    .bind(id, name, page, JSON.stringify(props), now()).run();
  return json({ ok: true });
}

// ---- router ----
export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!path.startsWith("/api/")) return null;
  const method = request.method;
  try {
    if (path === "/api/_site/events") return await siteEvents(request, env);
    if (path === "/api/_site/contact") return await contact(request, env);
    if (path === "/api/auth/config") return await authConfig(env);
    if (path === "/api/auth/google/start") return await authStart(request, env);
    if (path === "/api/auth/google/callback") return await authCallback(request, env);
    if (path === "/api/auth/me") return await authMe(request, env);
    if (path === "/api/auth/session") return method === "DELETE" ? await authLogout(request, env) : await authSession(request, env);
    if (path === "/api/auth/logout") return method === "POST" ? await authLogout(request, env) : json({ error: "method_not_allowed" }, 405);
    if (path === "/api/designs") return method === "POST" ? await saveDesign(request, env) : method === "GET" ? await listDesigns(request, env) : json({ error: "method_not_allowed" }, 405);
    const file = path.match(/^\/api\/designs\/(dsg_[a-f0-9]{16})$/);
    if (file) return method === "GET" ? await designFile(request, env, file[1]) : json({ error: "method_not_allowed" }, 405);
    if (path === "/api/pay/plan") return await payPlan(request, env);
    if (path === "/api/pay/status") return await payStatus(env);
    if (path === "/api/pay/checkout") return method === "GET" || method === "POST" ? await payCheckout(request, env, ctx) : json({ error: "method_not_allowed" }, 405);
    if (path === "/api/pay/portal") return method === "POST" ? await payPortal(request, env) : json({ error: "method_not_allowed" }, 405);
    if (path === "/api/pay/refresh") return method === "POST" ? await payRefresh(request, env) : json({ error: "method_not_allowed" }, 405);
    if (path === "/api/pay/webhook") return method === "POST" ? await payWebhook(request, env, ctx) : json({ error: "method_not_allowed" }, 405);
    return json({ error: "not_found" }, 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.error }, e.status);
    console.error("api-error:" + path, e?.message || e);
    return json({ error: "internal_error" }, 500);
  }
}

