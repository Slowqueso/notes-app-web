import type { AddressInfo } from "node:net";
import pg from "pg";
import { buildApp } from "../src/app.js";
import { type AuthConfig } from "../src/config.js";
import { hashPassword } from "../src/password.js";

export const TEST_PASSWORD = "correct horse battery staple";
export const TEST_SESSION_SECRET = "test-session-secret-test-session-secret";

export const baseUrl = () => process.env.TEST_BASE_URL!;

/** Auth config used by the shared test server and by startApp(). */
export function testAuthConfig(overrides: Partial<AuthConfig> = {}): AuthConfig {
  return {
    passwordHash: hashPassword(TEST_PASSWORD),
    sessionSecret: TEST_SESSION_SECRET,
    cookieSecure: false,
    sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
    loginRateLimit: { max: 5, windowMs: 15 * 60 * 1000 },
    ...overrides,
  };
}

/** Starts a private server (own rate-limit state) on the throwaway test DB. Call close() when done. */
export async function startApp(overrides: Partial<AuthConfig> = {}) {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const app = await buildApp({ pool, auth: testAuthConfig(overrides) });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const { port } = app.server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

export function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

/** Extracts the `name=value` cookie pair to send back as a Cookie header. */
export function cookiePair(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error("no set-cookie header");
  return setCookie.split(";")[0]!;
}

/** Signs in against the shared test server; returns a Cookie header value. Use in later tickets. */
export async function login(base = baseUrl()): Promise<string> {
  const res = await postJson(`${base}/api/auth/login`, { password: TEST_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  return cookiePair(res);
}
