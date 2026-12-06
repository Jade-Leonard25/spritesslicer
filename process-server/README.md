# FrameSlice Process API

Hono API for Cloudflare Workers with D1 and Drizzle. It handles community posts,
comments, nested replies, likes, feedback reports, and notifications. The Go
API remains responsible for authentication and signs the bearer tokens this
Worker verifies.

## Local development

```bash
bun install
cp .dev.vars.example .dev.vars
# Set SESSION_SIGNING_KEY in .dev.vars to the same value as server/.env.
bun run cf:typegen
bun run db:migrate:local
bun run dev
```

Run the Go auth API from `../server` and the Vue app from the repository root as
well. The process API runs at `http://localhost:8787`. Check `/healthz` for the
Worker and `/api/health/db` for the D1 binding.

## Create and bind a remote D1 database

```bash
bun run db:create
```

If Wrangler does not update `wrangler.jsonc` automatically, add the returned
database ID to the `DB` entry as `database_id`. Configure
`SESSION_SIGNING_KEY` as a Cloudflare secret with the same value used by the Go
auth API, and set `CORS_ALLOWED_ORIGINS` to the deployed frontend origin. Then
apply migrations and deploy:

```bash
bunx wrangler secret put SESSION_SIGNING_KEY
bun run db:migrate:remote
bun run deploy
```

Set `VITE_PROCESS_API_URL` in the frontend deployment to this Worker URL.
Existing community data in Neon is not copied automatically; export/import it
before switching production traffic if you need to preserve it.

## GitHub Actions deployment

`.github/workflows/deploy-process-server.yml` runs type-checks and tests on pull
requests to `main`. Every push to `main` then applies pending remote D1
migrations and deploys the Worker with Wrangler. Add these repository settings
under **Settings → Secrets and variables → Actions**:

- Secret `CLOUDFLARE_API_TOKEN` with Workers Scripts Edit and D1 Edit access.
- Variable `CLOUDFLARE_ACCOUNT_ID` with your Cloudflare account ID.

Set the Worker secret `SESSION_SIGNING_KEY` separately in Cloudflare; it must
match the Go auth server key and is not stored in GitHub or this workflow. If
Cloudflare Git builds are also enabled for this Worker, disable their automatic
deploy to avoid duplicate deployments. The allowed frontend origin is configured
as `CORS_ALLOWED_ORIGINS` in `wrangler.jsonc`.

## Daily community metrics

The `community_metrics_daily` table stores UTC daily totals for `posts`,
`comments`, and `likes`. Database triggers count new posts, replies (including
nested replies), and likes on posts or replies. Unlike actions do not reduce
the daily `likes` activity count. Registration and login events are not tracked.
The table is ready for a future analytics endpoint and client graph.

## Available commands

- `bun run dev` — run the Worker locally with Wrangler.
- `bun run typecheck` — type-check the Worker.
- `bun run db:generate` — generate D1 SQL migrations from `src/db/schema.ts`.
- `bun run db:migrate:local` — apply migrations to Wrangler's local D1.
- `bun run db:migrate:remote` — apply migrations to the configured remote D1.
- `bun run deploy` — deploy the Worker.
