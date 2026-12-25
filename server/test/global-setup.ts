import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { buildApp } from "../src/app.js";
import { migrate } from "../src/migrate.js";
import { testAuthConfig } from "./helpers.js";

// Admin connection used only to create/drop the throwaway database (ADR-0002).
const adminUrl =
  process.env.TEST_ADMIN_DATABASE_URL ?? "postgres://notes:notes@localhost:5433/postgres";

export default async function setup() {
  const dbName = `notes_test_${randomBytes(4).toString("hex")}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`);

  const url = new URL(adminUrl);
  url.pathname = `/${dbName}`;
  const databaseUrl = url.toString();

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  await migrate(client);
  client.release();

  const app = await buildApp({ pool, auth: testAuthConfig() });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const { port } = app.server.address() as AddressInfo;

  process.env.TEST_BASE_URL = `http://127.0.0.1:${port}`;
  process.env.TEST_DATABASE_URL = databaseUrl;

  return async () => {
    await app.close();
    await pool.end();
    await admin.query(`DROP DATABASE ${dbName} WITH (FORCE)`);
    await admin.end();
  };
}
