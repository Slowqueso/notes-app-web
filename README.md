
## Running

- `docker compose up --build` (or `npm start`): Postgres + app at http://localhost:3000
- `npm run dev`: Postgres in Docker, server with reload on :3000, Vite on :5173 (copy `.env.example` to `.env` first)
- `npm run migrate`: apply SQL migrations from `server/migrations`
- `npm run test:ci`: start Postgres, then run API tests over HTTP against a throwaway database (ADR-0002)
- `npm run typecheck`

Config comes from env vars: `DATABASE_URL` (required), `PORT`, `HOST`; Compose also reads `POSTGRES_*`.
