import pg from "pg";
import { loadConfig } from "./config.js";
import { migrate } from "./migrate.js";

const pool = new pg.Pool({ connectionString: loadConfig().databaseUrl });
const client = await pool.connect();
try {
  const applied = await migrate(client);
  console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Up to date");
} finally {
  client.release();
  await pool.end();
}
