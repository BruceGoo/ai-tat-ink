// AI 纹身生成 参考 Tat Ink: metered cloud generation (Replicate), signed-in buyers only.
import { json, fail, readJson, requireUser, hex, now } from "./util.mjs";

export const CLOUD_CREDITS_PER_MONTH = { pro: 300, studio: 800 };

export function tierOf(plan) {
  if (!plan) return "free";
  if (plan.status !== "active") return "free";
  return plan.tier_id === "studio" ? "studio" : plan.tier_id === "pro" ? "pro" : "free";
}

// Credits the buyer may spend now: the plan's monthly allowance in its current period, plus unexpired packs.
export async function remainingCredits(env, userId) {
  const plan = await env.DB.prepare("SELECT tier_id, period, status, credits_total, credits_used, pack_credits, credits_reset_at, current_period_end FROM plans WHERE user_id = ?").bind(userId).first();
  const tier = tierOf(plan);
  let monthly = 0;
  if (tier !== "free") {
    const monthKey = (plan.credits_reset_at || "").slice(0, 7);
    const thisMonth = now().slice(0, 7);
    if (monthKey !== thisMonth) {
      await env.DB.prepare("UPDATE plans SET credits_used = 0, credits_reset_at = ? WHERE user_id = ?").bind(now(), userId).run();
      monthly = CLOUD_CREDITS_PER_MONTH[tier];
    } else monthly = Math.max(0, (plan.credits_total || CLOUD_CREDITS_PER_MONTH[tier]) - (plan.credits_used || 0));
  }
  return { plan, tier, monthly, packs: plan?.pack_credits || 0, total: monthly + (plan?.pack_credits || 0) };
}

export async function spendCredit(env, userId, credits) {
  const fromMonthly = Math.min(credits.monthly, 1);
  await env.DB.prepare("UPDATE plans SET credits_used = COALESCE(credits_used, 0) + ?, pack_credits = MAX(0, COALESCE(pack_credits, 0) - ?), credits_reset_at = COALESCE(credits_reset_at, ?) WHERE user_id = ?")
    .bind(fromMonthly, 1 - fromMonthly, now(), userId).run();
}

const REPLICATE_MODEL = env => (env.REPLICATE_MODEL || "stabilityai/sd-turbo").replace(/[^a-z0-9_.-\/]/gi, "");

export async function cloudGenerate(request, env) {
  const session = await requireUser(request, env);
  const body = await readJson(request);
  const prompt = String(body.prompt || "").trim().slice(0, 500);
  if (!prompt) fail(400, "prompt_required");
  const style = String(body.style || "").slice(0, 40);
  const placement = String(body.placement || "").slice(0, 40);
  const width = Math.min(1024, Math.max(256, Number(body.width) || 768));
  const height = Math.min(1024, Math.max(256, Number(body.height) || 768));
  if (!env.REPLICATE_API_TOKEN) fail(503, "replicate_not_connected");
  const credits = await remainingCredits(env, session.userId);
  if (credits.tier === "free" || credits.total < 1) fail(429, "quota_exceeded");
  const fullPrompt = [prompt, style, placement, "tattoo design, black ink on white, stencil-ready"].filter(Boolean).join(", ");
  const res = await fetch(`https://api.replicate.com/v1/models/${REPLICATE_MODEL(env)}/predictions`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.REPLICATE_API_TOKEN}`, "content-type": "application/json", prefer: "wait" },
    body: JSON.stringify({ input: { prompt: fullPrompt, width, height, num_inference_steps: 1, guidance_scale: 0 } }),
    signal: AbortSignal.timeout(55000),
  }).catch(() => null);
  if (!res) fail(504, "generation_timeout");
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status === "failed" || data.error) fail(502, "generation_failed");
  const output = Array.isArray(data.output) ? data.output[0] : data.output;
  if (typeof output !== "string" || !/^https?:\/\//.test(output)) fail(502, "generation_failed");
  await spendCredit(env, session.userId, credits);
  const id = "dsg_" + hex(8);
  const createdAt = now();
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  let imageUrl = output;
  if (env.IMAGES) {
    const image = await fetch(output).catch(() => null);
    if (image?.ok) {
      const r2Key = `designs/${session.userId}/${id}.png`;
      await env.IMAGES.put(r2Key, image.body, { httpMetadata: { contentType: image.headers.get("content-type") || "image/webp" } });
      imageUrl = `/api/designs/${id}`;
      await env.DB.prepare("INSERT INTO designs (id, user_id, prompt, style, placement, tier, r2_key, image_url, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, session.userId, prompt, style, placement, credits.tier, r2Key, imageUrl, createdAt, expiresAt).run();
    }
  }
  const left = await remainingCredits(env, session.userId);
  return json({ image_url: imageUrl, design_id: id, prompt, style, placement, created_at: createdAt, expires_at: expiresAt, credits_remaining: left.total });
}
