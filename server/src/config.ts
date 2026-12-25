export type Config = {
  databaseUrl: string;
  port: number;
  host: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port)) throw new Error("PORT must be an integer");
  return { databaseUrl, port, host: env.HOST ?? "0.0.0.0" };
}
