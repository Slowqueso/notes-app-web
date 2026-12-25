export type AuthConfig = {
  passwordHash: string;
  sessionSecret: string;
  cookieSecure: boolean;
  sessionTtlMs: number;
  loginRateLimit: { max: number; windowMs: number };
};

export type Config = {
  databaseUrl: string;
  port: number;
  host: string;
  /** Honour X-Forwarded-For (client IP for the login rate limit). Only enable behind a proxy you control. */
  trustProxy: boolean;
  auth: AuthConfig;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const missing = ["DATABASE_URL", "PASSWORD_HASH", "SESSION_SECRET"].filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        "Generate PASSWORD_HASH with `npm run hash-password -- <password>` and SESSION_SECRET with `openssl rand -hex 32`. See README.",
    );
  }
  const databaseUrl = env.DATABASE_URL!;
  const passwordHash = env.PASSWORD_HASH!;
  const sessionSecret = env.SESSION_SECRET!;
  if (sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters (openssl rand -hex 32)");
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port)) throw new Error("PORT must be an integer");
  return {
    databaseUrl,
    port,
    host: env.HOST ?? "0.0.0.0",
    trustProxy: env.TRUST_PROXY === "true",
    auth: {
      passwordHash,
      sessionSecret,
      cookieSecure: env.COOKIE_SECURE === "true",
      sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
      loginRateLimit: { max: 5, windowMs: 15 * 60 * 1000 },
    },
  };
}
