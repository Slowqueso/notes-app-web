import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_NAME = "session";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** Token is `<expiryMs>.<hmac>`. Stateless: the Owner is the only principal. */
export function createSessionToken(secret: string, ttlMs: number, now = Date.now()): string {
  const payload = String(now + ttlMs);
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): boolean {
  if (!token) return false;
  const [payload, mac, ...rest] = token.split(".");
  if (!payload || !mac || rest.length) return false;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const expiry = Number(payload);
  return Number.isFinite(expiry) && expiry > now;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function serializeSessionCookie(value: string, opts: { maxAgeSec: number; secure: boolean }): string {
  return [
    `${COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${opts.maxAgeSec}`,
    ...(opts.secure ? ["Secure"] : []),
  ].join("; ");
}
