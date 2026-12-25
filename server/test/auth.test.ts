import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_PASSWORD, baseUrl, cookiePair, login, postJson, startApp } from "./helpers.js";

describe("login", () => {
  it("signs in with the correct password and sets a hardened session cookie", async () => {
    const res = await postJson(`${baseUrl()}/api/auth/login`, { password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    expect(setCookie).toMatch(/Path=\//i);
  });

  it("rejects a wrong password without setting a cookie", async () => {
    const app = await startApp();
    try {
      const res = await postJson(`${app.baseUrl}/api/auth/login`, { password: "nope" });
      expect(res.status).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
    } finally {
      await app.close();
    }
  });

  it("rejects a missing password", async () => {
    const app = await startApp();
    try {
      const res = await postJson(`${app.baseUrl}/api/auth/login`, {});
      expect(res.status).toBe(401);
    } finally {
      await app.close();
    }
  });
});

describe("session", () => {
  it("persists across requests via the cookie", async () => {
    const cookie = await login();
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${baseUrl()}/api/auth/session`, { headers: { cookie } });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ authenticated: true });
    }
  });

  it("is rejected when the cookie is tampered with", async () => {
    const cookie = await login();
    const res = await fetch(`${baseUrl()}/api/auth/session`, {
      headers: { cookie: cookie.slice(0, -2) + "xx" },
    });
    expect(res.status).toBe(401);
  });

  it("is rejected once it has expired", async () => {
    const app = await startApp({ sessionTtlMs: -1000 });
    try {
      const res = await postJson(`${app.baseUrl}/api/auth/login`, { password: TEST_PASSWORD });
      const check = await fetch(`${app.baseUrl}/api/auth/session`, {
        headers: { cookie: cookiePair(res) },
      });
      expect(check.status).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("is rejected when signed with a different secret", async () => {
    const a = await startApp({ sessionSecret: "secret-a-secret-a-secret-a-secret-a" });
    const b = await startApp({ sessionSecret: "secret-b-secret-b-secret-b-secret-b" });
    try {
      const res = await postJson(`${a.baseUrl}/api/auth/login`, { password: TEST_PASSWORD });
      const check = await fetch(`${b.baseUrl}/api/auth/session`, {
        headers: { cookie: cookiePair(res) },
      });
      expect(check.status).toBe(401);
    } finally {
      await a.close();
      await b.close();
    }
  });
});

describe("logout", () => {
  it("ends the session by clearing the cookie", async () => {
    const cookie = await login();
    const res = await postJson(`${baseUrl()}/api/auth/logout`, {}, { cookie });
    expect(res.status).toBe(204);
    const cleared = cookiePair(res);
    const check = await fetch(`${baseUrl()}/api/auth/session`, { headers: { cookie: cleared } });
    expect(check.status).toBe(401);
  });
});

describe("protection", () => {
  it("rejects unauthenticated requests to API routes, known or not", async () => {
    for (const path of ["/api/auth/session", "/api/notes", "/api/anything"]) {
      const res = await fetch(`${baseUrl()}${path}`);
      expect(res.status).toBe(401);
    }
    const out = await postJson(`${baseUrl()}/api/auth/logout`, {});
    expect(out.status).toBe(401);
  });

  it("keeps health public for container healthchecks", async () => {
    const res = await fetch(`${baseUrl()}/api/health`);
    expect(res.status).toBe(200);
  });
});

describe("login rate limiting", () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    app = await startApp({ loginRateLimit: { max: 3, windowMs: 60_000 } });
  });
  afterAll(() => app.close());

  it("blocks further attempts, even with the right password, after repeated failures", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await postJson(`${app.baseUrl}/api/auth/login`, { password: "wrong" });
      expect(res.status).toBe(401);
    }
    const blocked = await postJson(`${app.baseUrl}/api/auth/login`, { password: TEST_PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(blocked.headers.get("set-cookie")).toBeNull();
  });
});

describe("no accounts", () => {
  it("has no sign-up route and no users table", async () => {
    const res = await postJson(`${baseUrl()}/api/auth/signup`, { password: "x" });
    expect(res.status).toBe(401); // protected catch-all: nothing public exists there
    const signup = await postJson(`${baseUrl()}/api/auth/signup`, { password: "x" }, { cookie: await login() });
    expect(signup.status).toBe(404);
  });
});
