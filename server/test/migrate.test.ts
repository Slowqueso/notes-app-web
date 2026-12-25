import pg from "pg";
import { describe, expect, it } from "vitest";
import { migrate } from "../src/migrate.js";

describe("migrations", () => {
  it("apply to a clean database and are idempotent", async () => {
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      await pool.query("DROP SCHEMA IF EXISTS scratch CASCADE; CREATE SCHEMA scratch");
      const client = await pool.connect();
      try {
        await client.query("SET search_path TO scratch");
        const first = await migrate(client);
        expect(first.length).toBeGreaterThan(0);
        const tables = await client.query(
          "SELECT table_name FROM information_schema.tables WHERE table_schema = 'scratch'",
        );
        expect(tables.rows.map((r) => r.table_name)).toContain("app_info");
        expect(await migrate(client)).toEqual([]);
      } finally {
        client.release();
      }
    } finally {
      await pool.query("DROP SCHEMA IF EXISTS scratch CASCADE");
      await pool.end();
    }
  });
});
