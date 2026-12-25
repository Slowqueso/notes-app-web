import { defineConfig } from "@playwright/test";

// Port 3100 by default; override with E2E_PORT. The database is a throwaway Postgres container
// on a random host port, started by e2e/global-setup.ts, so it never clashes with `npm run dev`'s 5433.
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${E2E_PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
