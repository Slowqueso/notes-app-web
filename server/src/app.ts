import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import type { Pool } from "pg";
import { registerAuth } from "./auth.js";
import type { AuthConfig } from "./config.js";
import { registerExport } from "./export.js";
import { registerNotes } from "./notes.js";

const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");

export async function buildApp({ pool, auth, trustProxy = false }: { pool: Pool; auth: AuthConfig; trustProxy?: boolean }) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" && !process.env.VITEST, trustProxy });

  registerAuth(app, auth);
  registerNotes(app, pool);
  registerExport(app, pool);

  app.get("/api/health", async (_req, reply) => {
    try {
      await pool.query("SELECT 1");
      return { status: "ok", database: "up" };
    } catch {
      return reply.code(503).send({ status: "error", database: "down" });
    }
  });

  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
  }

  return app;
}
