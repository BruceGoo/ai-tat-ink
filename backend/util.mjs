// Shared helpers of the site's Worker API.
export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
export const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
export const sha = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
export class HttpError extends Error {
  constructor(status, error) { super(error); this.status = status; this.error = error; }
}
export const fail = (status, error) => { throw new HttpError(status, error); };
export async function readJson(request) {
  let raw;
  try { raw = await request.text(); } catch { return fail(400, "invalid_json"); }
  if (raw.length > 20000) return fail(413, "payload_too_large");
  try { return raw ? JSON.parse(raw) : {}; } catch { return fail(400, "invalid_json"); }
}
const now = () => new Date().toISOString();
const SESSION_COOKIE = "ss_session";
const cookiesOf = (request) => {
  const out = {};
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
};
export async function getSession(request, env) {
  const token = cookiesOf(request)[SESSION_COOKIE];
  if (!token || token.length > 128) return null;
  const hash = await sha(token);
  const row = await env.DB.prepare("SELECT s.user_id AS userId, s.expires_at AS expiresAt, u.email AS email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?").bind(hash).first();
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash).run();
    return null;
  }
  return { userId: row.userId, email: row.email };
}
export async function requireUser(request, env) {
  const session = await getSession(request, env);
  if (!session) fail(401, "auth_required");
  return session;
}

// One visitor identity for everything the Worker stores (generate.mjs, pay.mjs, designs):
// a signed-in user's id, else the ss_anon cookie. Returns the Set-Cookie to attach when a
// fresh anonymous visitor was just assigned.
const ANON_COOKIE = "ss_anon";
export async function visitorOf(request, env) {
  const session = await getSession(request, env);
  if (session?.userId) return { userId: session.userId, kind: "user", anonCookie: null };
  const existing = cookiesOf(request)[ANON_COOKIE];
  if (/^[a-f0-9]{16}$/.test(existing || "")) return { userId: existing, kind: "anon", anonCookie: null };
  const fresh = hex(16);
  return { userId: fresh, kind: "anon", anonCookie: `${ANON_COOKIE}=${fresh}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000` };
}

export { now, SESSION_COOKIE, cookiesOf };
