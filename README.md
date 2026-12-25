
## Running

- `docker compose up --build` (or `npm start`): Postgres + app at http://localhost:3000
- `npm run dev`: Postgres in Docker, server with reload on :3000, Vite on :5173 (copy `.env.example` to `.env` first)
- `npm run migrate`: apply SQL migrations from `server/migrations`
- `npm run test:ci`: start Postgres, then run API tests over HTTP against a throwaway database (ADR-0002)
- `npm run test:e2e`: Playwright browser flows (sign in/autosave/Ctrl+S, two-tab conflict, search). Needs Docker; starts its own throwaway Postgres on a random port, builds web, serves the app on :3100 (`E2E_PORT` to change), then tears everything down. First run: `npx playwright install chromium`. Not part of `npm test`.
- `npm run typecheck`

Config comes from env vars: `DATABASE_URL`, `PASSWORD_HASH` (generate with `npm run hash-password -- <password>`) and `SESSION_SECRET` (32+ chars) are required; `PORT`, `HOST`, `COOKIE_SECURE` (set `true` behind HTTPS), `TRUST_PROXY` (set `true` only behind a reverse proxy) are optional; Compose also reads `POSTGRES_*`.

## Production deploy

`docker-compose.prod.yml` runs Postgres plus one Node server that serves `/api` and the built frontend on the same origin (no CORS). Postgres is not published to the host.

1. Copy `.env.example` to `.env` and set the required values:

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `POSTGRES_PASSWORD` | yes (prod Compose) | Database password. `POSTGRES_USER`/`POSTGRES_DB` default to `notes`. |
   | `PASSWORD_HASH` | yes | The Owner's password hash, see below. |
   | `SESSION_SECRET` | yes | 32+ random chars: `openssl rand -hex 32`. |
   | `DATABASE_URL` | yes (server) | Built by Compose from the `POSTGRES_*` values; set it yourself only when running the server outside Compose. |
   | `COOKIE_SECURE` | no | Defaults to `true` in prod Compose. Keep it on behind HTTPS; set `false` only for plain-HTTP testing. |
   | `TRUST_PROXY` | no | Defaults to `false`. Set `true` only behind a reverse proxy you control: the login rate limit then keys on `X-Forwarded-For` instead of the proxy's IP (otherwise all clients share one limit). Never enable it when the app is directly exposed, since clients could spoof the header. |
   | `PORT`, `HOST` | no | Default `3000`, `0.0.0.0`. |

2. Start it: `docker compose -f docker-compose.prod.yml up -d --build`, then open `http://localhost:3000`. Put a TLS reverse proxy in front for real use.

If a required variable is missing, Compose refuses to start and names it; the server also exits at boot listing every missing variable.

### Generate the password hash

```sh
npm run hash-password -- 'your password'
```

Copy the printed `scrypt:...` value into `PASSWORD_HASH` in `.env`. It contains no `$`, so it is safe in `.env` and Compose.

### Back up and restore Postgres

```sh
# backup
docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U notes -d notes -Fc > notes-$(date +%F).dump

# restore into an empty database (stop the app first: docker compose -f docker-compose.prod.yml stop app)
docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -U notes -d notes --clean --if-exists < notes-2026-01-01.dump
```

Adjust `-U`/`-d` if you changed `POSTGRES_USER`/`POSTGRES_DB`. Store dumps off the host. The `pgdata` volume holds the live data; do not delete it with `docker compose down -v`.

## Export

Click **Export** in the toolbar (or `GET /api/export` with a session cookie) to download a zip of all non-trashed Notes. Each Note is a `.md` file in a folder named for its Note Date (`YYYY-MM-DD/title-shortid.md`), starting with YAML frontmatter (`note_date`, `created_at`, `updated_at`) followed by the unchanged body. There is no import.
