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
  auth: AuthConfig;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port)) throw new Error("PORT must be an integer");
  const passwordHash = env.PASSWORD_HASH;
  if (!passwordHash) throw new Error("PASSWORD_HASH is required (generate with: npm run hash-password -- <password>)");
  const sessionSecret = env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) throw new Error("SESSION_SECRET is required (at least 32 characters)");
  return {
    databaseUrl,
    port,
    host: env.HOST ?? "0.0.0.0",
    auth: {
      passwordHash,
      sessionSecret,
      cookieSecure: env.COOKIE_SECURE === "true",
      sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
      loginRateLimit: { max: 5, windowMs: 15 * 60 * 1000 },
    },
  };
}
