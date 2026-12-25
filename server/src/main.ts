import pg from "pg";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { migrate } from "./migrate.js";

const config = loadConfig();
const pool = new pg.Pool({ connectionString: config.databaseUrl });

const client = await pool.connect();
try {
  await migrate(client);
} finally {
  client.release();
}

const app = await buildApp({ pool, auth: config.auth, trustProxy: config.trustProxy });
await app.listen({ port: config.port, host: config.host });
