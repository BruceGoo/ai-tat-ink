// AI 纹身生成 参考 Tat Ink — cloud generation, exactly as backend-contract.md specifies:
//   POST /api/generate               metered entry: idea 4–200 chars, style/placement enums,
//                                    turnstile_token required for anonymous calls. Calls
//                                    Replicate FLUX schnell with Prefer: wait and answers
//                                    {id, status}; one allowance unit is spent ONLY when
//                                    images actually came back (no spend on any failure).
//   GET  /api/generate               unmetered quota + Turnstile site key read for the tool.
//   GET  /api/generate/status/:id    poll (60 req/min): resolves the prediction and returns
//                                    the 4 image urls. generation_jobs keeps metadata only —
//                                    the site stores no images; they load from the provider.
//   GET  /api/generate/file/:id/:n   streams one image back as a same-origin PNG attachment
//                                    so a visitor's download is a real download (no storage).
// Honest unconnected states: 503 replicate_not_connected without REPLICATE_API_TOKEN;
// anonymous calls also need TURNSTILE_SECRET_KEY (503 turnstile_not_connected) — both are
// the owner's to add; signed-in visitors are never asked for a token.
import { json, fail, readJson, visitorOf, hex, now } from "./util.mjs";
import { recordTrialTask } from "./trial-task.mjs";
import { TIER_MONTHLY, ANON_DAILY, MEMBER_FREE_MONTHLY } from "./pay.mjs";

const STYLES = {
  line: "single-weight clean black linework",
  minimal: "minimalist simple lines with lots of negative space",
  grey: "black-and-grey shading with smooth gradients",
  trad: "bold traditional tattoo flash style with solid black areas",
  geo: "geometric construction built from circles, triangles and straight lines",
};
const PLACEMENTS = { arm: "for the upper arm", calf: "for the calf", back: "for the back", chest: "for the chest", wrist: "for the wrist" };

const dayKey = () => new Date().toISOString().slice(0, 10);
const monthKey = () => new Date().toISOString().slice(0, 7);

// FLUX schnell version: the contract's "version" points at the model's current release,
// resolved from the provider instead of a frozen hash, cached per isolate for a day.
let fluxVersionId = "";
let fluxVersionAt = 0;
async function fluxVersion(env) {
  if (fluxVersionId && Date.now() - fluxVersionAt < 86400000) return fluxVersionId;
  const res = await fetch("https://api.replicate.com/v1/models/black-forest-labs/flux-schnell", {
    headers: { authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  const data = res && res.ok ? await res.json().catch(() => ({})) : {};
  const id = String(data?.latest_version?.id || "");
  if (id) { fluxVersionId = id; fluxVersionAt = Date.now(); }
  return id;
}

const predictionOf = async (env, pid) => {
  if (!pid) return null;
  const res = await fetch(`https://api.replicate.com/v1/predictions/${encodeURIComponent(pid)}`, {
    headers: { authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  return res && res.ok ? await res.json().catch(() => null) : null;
};

const imagesOf = (pred) =>
  (Array.isArray(pred?.output) ? pred.output : []).filter((u) => /^https:\/\//.test(String(u))).slice(0, 4);

// ---- quota -----------------------------------------------------------------
async function usedOf(env, subject, period) {
  try {
    const row = await env.DB.prepare("SELECT used FROM usage_counters WHERE subject = ? AND period = ?").bind(subject, period).first();
    return Number(row?.used || 0);
  } catch { return 0; }
}

async function quotaOf(env, who) {
  if (who.kind === "user") {
    let plan = null;
    try {
      plan = await env.DB.prepare("SELECT tier_id, status, credits_total, credits_used, pack_credits, current_period_end FROM plans WHERE user_id = ?").bind(who.userId).first();
    } catch { plan = null; }
    if (plan && plan.status === "active" && TIER_MONTHLY[plan.tier_id]) {
      const resetDue = !plan.current_period_end || new Date(plan.current_period_end).getTime() < Date.now();
      const left = resetDue ? TIER_MONTHLY[plan.tier_id] : Math.max(0, Number(plan.credits_total || 0) - Number(plan.credits_used || 0));
      const pack = Math.max(0, Number(plan.pack_credits || 0));
      return { kind: "plan", tier: plan.tier_id, monthly: { total: TIER_MONTHLY[plan.tier_id], left }, pack, remaining: left + pack };
    }
    const used = await usedOf(env, who.userId, monthKey());
    const left = Math.max(0, MEMBER_FREE_MONTHLY - used);
    return { kind: "member_free", monthly: { total: MEMBER_FREE_MONTHLY, left }, remaining: left };
  }
  const used = await usedOf(env, who.userId, dayKey());
  const left = Math.max(0, ANON_DAILY - used);
  return { kind: "anon", daily: { total: ANON_DAILY, left }, remaining: left };
}

// One successful generation: the contract's usage_counters row for every tier, and for a
// paid plan also the plan's own credits (what the visitor's quota line shows).
async function spend(env, subject, tier) {
  try {
    await env.DB.prepare("INSERT INTO usage_counters (subject, period, used, tier) VALUES (?, ?, 1, ?) ON CONFLICT(subject, period) DO UPDATE SET used = used + 1")
      .bind(subject, tier === "anon" ? dayKey() : monthKey(), tier).run();
    if (TIER_MONTHLY[tier]) {
      const plan = await env.DB.prepare("SELECT credits_total, credits_used, pack_credits, current_period_end FROM plans WHERE user_id = ?").bind(subject).first();
      if (plan) {
        const resetDue = !plan.current_period_end || new Date(plan.current_period_end).getTime() < Date.now();
        if (resetDue) {
          await env.DB.prepare("UPDATE plans SET credits_used = 1, credits_reset_at = ?, updated_at = ? WHERE user_id = ?").bind(now(), now(), subject).run();
        } else if (Number(plan.credits_used || 0) < Number(plan.credits_total || 0)) {
          await env.DB.prepare("UPDATE plans SET credits_used = credits_used + 1, updated_at = ? WHERE user_id = ?").bind(now(), subject).run();
        } else if (Number(plan.pack_credits || 0) > 0) {
          await env.DB.prepare("UPDATE plans SET pack_credits = pack_credits - 1, updated_at = ? WHERE user_id = ?").bind(now(), subject).run();
        }
      }
    }
  } catch { /* the ledger must never break a delivered result */ }
}

const resetsOf = (kind) => {
  const d = new Date();
  if (kind === "anon") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
};

// Turnstile protects the anonymous entry (contract service cloudflare_turnstile).
// The verify endpoint comes from the owner's TURNSTILE_VERIFY_URL var and the
// widget source from TURNSTILE_API_SRC (both the owner's to set); with either
// missing the anonymous entry answers its honest 503 turnstile_not_connected.
async function verifyTurnstile(env, request, token) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_VERIFY_URL) fail(503, "turnstile_not_connected");
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: String(token || "") });
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.set("remoteip", ip);
  const res = await fetch(env.TURNSTILE_VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(10000) }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!data.success) fail(400, "invalid_input");
}

const promptOf = (idea, style, placement) =>
  `${STYLES[style]} tattoo design of ${idea}, ${PLACEMENTS[placement]}, single subject on a plain white background, high contrast black ink only, no text, no letters, no watermark`;

async function predict(env, prompt) {
  const version = await fluxVersion(env);
  if (!version) fail(502, "generation_failed");
  const res = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: { authorization: `Bearer ${env.REPLICATE_API_TOKEN}`, "content-type": "application/json", prefer: "wait" },
    body: JSON.stringify({ version, input: { prompt, width: 1024, height: 1024, num_outputs: 4, output_format: "png" } }),
    signal: AbortSignal.timeout(120000),
  }).catch(() => null);
  if (!res) fail(504, "generation_timeout");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(502, "generation_failed");
  return data;
}

// trial_task: one server-side settlement per terminal outcome; probes and QA excluded.
function reportTrial(env, request, jobId, tier, outcome) {
  try {
    if (env.SHIPSITE_ENVIRONMENT !== "production" || !env.ANALYTICS_GA4_ID) return;
    if (request.headers.get("x-shipsite-qa-visit")) return;
    void recordTrialTask(env.DB, {
      projectId: env.SHIPSITE_PROJECT_ID,
      jobId,
      completedAt: new Date().toISOString(),
      outcome,
      access: TIER_MONTHLY[tier] ? "paid" : "free",
      allowance: TIER_MONTHLY[tier] ? null : MEMBER_FREE_MONTHLY,
      realVisitor: true,
      analyticsAllowed: true,
    });
  } catch { /* reporting must never break the response */ }
}

// 90-day retention for counters and jobs (contract), best-effort under waitUntil.
async function prune(env) {
  const cut = new Date(Date.now() - 90 * 86400000).toISOString();
  const dayCut = cut.slice(0, 10);
  const monthCut = cut.slice(0, 7);
  try {
    await env.DB.prepare("DELETE FROM usage_counters WHERE (LENGTH(period) = 10 AND period < ?) OR (LENGTH(period) = 7 AND period < ?)").bind(dayCut, monthCut).run();
    await env.DB.prepare("DELETE FROM generation_jobs WHERE created_at < ?").bind(cut).run();
  } catch { /* best effort */ }
}

export async function generate(request, env, ctx) {
  const body = await readJson(request);
  const idea = String(body.idea || "").trim().replace(/\s+/g, " ");
  const style = String(body.style || "");
  const placement = String(body.placement || "");
  if (idea.length < 4 || idea.length > 200 || !STYLES[style] || !PLACEMENTS[placement]) fail(400, "invalid_input");
  if (!env.REPLICATE_API_TOKEN) fail(503, "replicate_not_connected");
  const who = await visitorOf(request, env);
  if (who.kind === "anon") await verifyTurnstile(env, request, body.turnstile_token);
  const q = await quotaOf(env, who);
  if (q.remaining < 1) return json({ id: null, status: "error", error: "quota_exceeded", resets: resetsOf(q.kind) }, 429);
  const genId = "gen_" + hex(12);
  const pred = await predict(env, promptOf(idea, style, placement));
  const images = imagesOf(pred);
  const done = pred.status === "succeeded" && images.length > 0;
  if (!done && !["starting", "processing"].includes(String(pred.status || ""))) fail(502, "generation_failed");
  await env.DB.prepare("INSERT INTO generation_jobs (id, subject, idea, style, placement, tier, replicate_prediction_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(genId, who.userId, idea, style, placement, q.kind === "plan" ? q.tier : q.kind, String(pred.id || ""), done ? "done" : "pending", now()).run();
  if (done) {
    await spend(env, who.userId, q.kind === "plan" ? q.tier : q.kind);
    reportTrial(env, request, genId, q.kind === "plan" ? q.tier : q.kind, "ok");
  }
  if (Math.random() < 0.05 && ctx?.waitUntil) ctx.waitUntil(prune(env));
  const res = json({ id: genId, status: done ? "done" : "pending", error: null });
  if (who.anonCookie) res.headers.append("set-cookie", who.anonCookie);
  return res;
}

// Status polls: 60/min per visitor (best-effort in-memory limiter per isolate).
const pollSeen = new Map();
const allowPoll = (key) => {
  const t = Date.now();
  const arr = (pollSeen.get(key) || []).filter((x) => t - x < 60000);
  if (arr.length >= 60) return false;
  arr.push(t);
  pollSeen.set(key, arr);
  if (pollSeen.size > 5000) pollSeen.clear();
  return true;
};

export async function generateStatus(request, env, id) {
  if (!allowPoll(request.headers.get("cf-connecting-ip") || "unknown")) fail(429, "quota_exceeded");
  const row = await env.DB.prepare("SELECT id, subject, replicate_prediction_id, status, tier FROM generation_jobs WHERE id = ?").bind(id).first();
  if (!row) return json({ id, status: "error", images: null, error: "not_found" }, 404);
  if (row.status === "error") return json({ id: row.id, status: "error", images: null, error: "generation_failed" });
  const pred = await predictionOf(env, row.replicate_prediction_id);
  const images = imagesOf(pred);
  if (pred?.status === "succeeded" && images.length) {
    if (row.status !== "done") {
      await env.DB.prepare("UPDATE generation_jobs SET status = 'done' WHERE id = ?").bind(row.id).run();
      await spend(env, row.subject, row.tier);
    }
    return json({ id: row.id, status: "done", images, error: null });
  }
  if (["failed", "canceled"].includes(String(pred?.status || "")) || (pred?.status === "succeeded" && !images.length)) {
    await env.DB.prepare("UPDATE generation_jobs SET status = 'error' WHERE id = ?").bind(row.id).run();
    reportTrial(env, request, row.id, row.tier, "error");
    return json({ id: row.id, status: "error", images: null, error: "generation_failed" });
  }
  return json({ id: row.id, status: "pending", images: null, error: null });
}

// The download: stream the provider's PNG back as a same-origin attachment. Never stored.
export async function generateFile(env, id, n) {
  const row = await env.DB.prepare("SELECT replicate_prediction_id, status FROM generation_jobs WHERE id = ?").bind(id).first();
  if (!row || row.status !== "done") fail(404, "not_found");
  const idx = Math.min(3, Math.max(0, Number(n) || 0));
  const pred = await predictionOf(env, row.replicate_prediction_id);
  const url = imagesOf(pred)[idx];
  if (!url) fail(404, "not_found");
  const img = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!img || !img.ok) fail(404, "not_found");
  return new Response(img.body, {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=600", "content-disposition": `attachment; filename="tattoo-design-${idx + 1}.png"` },
  });
}

export async function quota(request, env) {
  const who = await visitorOf(request, env);
  const q = await quotaOf(env, who);
  const res = json({ quota: q, turnstile: { siteKey: env.TURNSTILE_SITE_KEY || null, apiSrc: env.TURNSTILE_API_SRC || null } });
  if (who.anonCookie) res.headers.append("set-cookie", who.anonCookie);
  return res;
}
