import type { FastifyInstance } from "fastify";
import type { AuthConfig } from "./config.js";
import { verifyPassword } from "./password.js";
import {
  COOKIE_NAME,
  createSessionToken,
  parseCookies,
  serializeSessionCookie,
  verifySessionToken,
} from "./session.js";

const PUBLIC_API_ROUTES = new Set(["/api/auth/login", "/api/health"]);

/** Registers /api/auth/* and a hook requiring a session on every other /api route (ADR-0001). */
export function registerAuth(app: FastifyInstance, config: AuthConfig) {
  // In-memory failed-attempt log per client IP. Fine for a single-process, single-Owner app.
  const failures = new Map<string, number[]>();

  const recentFailures = (ip: string, now: number) => {
    const list = (failures.get(ip) ?? []).filter((t) => now - t < config.loginRateLimit.windowMs);
    if (list.length) failures.set(ip, list);
    else failures.delete(ip);
    return list;
  };

  app.addHook("onRequest", async (req, reply) => {
    const path = req.url.split("?")[0]!;
    if (!path.startsWith("/api/") || PUBLIC_API_ROUTES.has(path)) return;
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    if (!verifySessionToken(token, config.sessionSecret)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
  });

  app.post("/api/auth/login", async (req, reply) => {
    const now = Date.now();
    const recent = recentFailures(req.ip, now);
    if (recent.length >= config.loginRateLimit.max) {
      const retryAfter = Math.max(1, Math.ceil((recent[0]! + config.loginRateLimit.windowMs - now) / 1000));
      return reply.code(429).header("retry-after", String(retryAfter)).send({ error: "too many attempts" });
    }
    const password = (req.body as { password?: unknown } | null)?.password;
    const ok = typeof password === "string" && (await verifyPassword(password, config.passwordHash));
    if (!ok) {
      failures.set(req.ip, [...recent, now]);
      return reply.code(401).send({ error: "invalid password" });
    }
    failures.delete(req.ip);
    const token = createSessionToken(config.sessionSecret, config.sessionTtlMs);
    return reply
      .header(
        "set-cookie",
        serializeSessionCookie(token, {
          maxAgeSec: Math.floor(config.sessionTtlMs / 1000),
          secure: config.cookieSecure,
        }),
      )
      .send({ authenticated: true });
  });

  app.post("/api/auth/logout", async (_req, reply) => {
    return reply
      .header("set-cookie", serializeSessionCookie("", { maxAgeSec: 0, secure: config.cookieSecure }))
      .code(204)
      .send();
  });

  app.get("/api/auth/session", async () => ({ authenticated: true }));
}
