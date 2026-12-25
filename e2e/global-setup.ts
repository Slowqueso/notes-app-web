import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { hashPassword } from "../server/src/password";

export const E2E_PASSWORD = "e2e correct horse battery staple";
const SESSION_SECRET = "e2e-session-secret-e2e-session-secret";

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(what: string, check: () => Promise<boolean> | boolean, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      if (await check()) return;
    } catch {
      /* not ready yet */
    }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${what}`);
}

export default async function globalSetup() {
  const port = Number(process.env.E2E_PORT ?? 3100);

  // Throwaway real Postgres on a random free host port (no clash with other worktrees' 5433).
  const container = docker(
    "run", "-d", "--rm",
    "-e", "POSTGRES_USER=notes", "-e", "POSTGRES_PASSWORD=notes", "-e", "POSTGRES_DB=notes",
    "-p", "127.0.0.1::5432",
    "postgres:17-alpine",
  );
  let server: ChildProcess | undefined;
  const teardown = async () => {
    if (server && server.exitCode === null) {
      // Stop the app before the database so its pool does not see the connection die.
      const exited = new Promise((r) => server!.once("exit", r));
      server.kill("SIGTERM");
      await Promise.race([exited, sleep(5000)]);
    }
    try {
      docker("rm", "-f", container);
    } catch {
      /* already gone */
    }
  };

  try {
    const hostPort = docker("port", container, "5432/tcp").split("\n")[0]!.split(":").pop()!;
    await waitFor("postgres", () => {
      docker("exec", container, "pg_isready", "-U", "notes", "-d", "notes");
      return true;
    });
    // pg_isready can pass during the init restart; give the real server a moment to settle.
    await sleep(1500);

    execFileSync("npm", ["run", "build", "-w", "web"], { stdio: "inherit" });

    server = spawn("npx", ["tsx", "src/main.ts"], {
      cwd: "server",
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        ...process.env,
        DATABASE_URL: `postgres://notes:notes@127.0.0.1:${hostPort}/notes`,
        PASSWORD_HASH: hashPassword(E2E_PASSWORD),
        SESSION_SECRET,
        COOKIE_SECURE: "false",
        HOST: "127.0.0.1",
        PORT: String(port),
      },
    });
    await waitFor("app server", async () => (await fetch(`http://127.0.0.1:${port}/api/auth/session`)).status > 0, 60);
  } catch (e) {
    await teardown();
    throw e;
  }
  return teardown;
}
