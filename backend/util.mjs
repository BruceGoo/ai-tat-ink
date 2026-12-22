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
const cookiesOf = (request) => Object.fromEntries((request.headers.get("cookie") || "").split(";").map((p) => p.trim()).filter(Boolean).map((p) => { const i = p.indexOf("="); return i < 0 ? [p, ""] : [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }));
const SESSION_COOKIE = "ss_session";
const now = () => new Date().toISOString();

