# FrameSlice API

Hono on Cloudflare Workers handles Better Auth authentication and community
posts, comments, nested replies, likes, feedback reports, and notifications.
Drizzle uses D1 for auth and community data. Existing Neon data is left
untouched; users from the former Go auth service must create new accounts.

## Local development

```bash
bun install
cp .dev.vars.example .dev.vars
# Replace BETTER_AUTH_SECRET with a random value of at least 32 characters.
bun run cf:typegen
bun run db:migrate:local
bun run dev
```

Run the Vue app from the repository root as well. The API runs at
`http://localhost:8787`. Check `/healthz` for the Worker and `/api/health/db`
for the D1 binding.

## Create and bind a remote D1 database

```bash
bun run db:create
```

If Wrangler does not update `wrangler.jsonc` automatically, add the returned
database ID to the `DB` entry as `database_id`. Configure
`BETTER_AUTH_SECRET` as a Cloudflare secret. Add `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` as
Worker secrets to enable social sign-in. Set `CORS_ALLOWED_ORIGINS` to the
frontend origin only (scheme and hostname, with no path or trailing slash) and
`BETTER_AUTH_URL` to the backend Worker URL (not the client URL). In Google
OAuth, use the backend Worker callback URL as the authorized redirect URI, not
a frontend route. Then apply migrations and deploy:

```bash
bunx wrangler secret put BETTER_AUTH_SECRET
bunx wrangler secret put GOOGLE_CLIENT_ID
bunx wrangler secret put GOOGLE_CLIENT_SECRET
bunx wrangler secret put GITHUB_CLIENT_ID
bunx wrangler secret put GITHUB_CLIENT_SECRET
bun run db:migrate:remote
bun run deploy
```

Configure the Google and GitHub OAuth callback URLs as
`https://edit-slicer.dashboard-slicer.workers.dev/api/auth/callback/google`
and
`https://edit-slicer.dashboard-slicer.workers.dev/api/auth/callback/github`.
After OAuth, the Worker redirects through `/api/auth/social-handoff` and the
dashboard exchanges the one-time code at
`/api/auth/social-handoff/exchange`. Add the dashboard origin to
`CORS_ALLOWED_ORIGINS` so it is trusted by Better Auth and allowed by CORS.
The existing Neon database remains untouched, but legacy Go accounts and
sessions are not migrated.

Set `VITE_PROCESS_API_URL` in the frontend deployment to this Worker URL.

## GitHub Actions deployment

`.github/workflows/deploy-process-server.yml` runs type-checks and tests for
changes under `process-server/` on pull requests to `main`. Matching pushes to
`main` apply pending remote D1 migrations and deploy the API Worker with
Wrangler. The client Worker is deployed separately by
`.github/workflows/deploy-client.yml`. Both workflows use these repository
settings under **Settings → Secrets and variables → Actions**:

- Secret `CLOUDFLARE_API_TOKEN` with Workers Scripts Edit and D1 Edit access.
- Variable `CLOUDFLARE_ACCOUNT_ID` with your Cloudflare account ID.

Set `BETTER_AUTH_SECRET` and OAuth provider credentials as Worker secrets in
Cloudflare; they are not stored in GitHub or this workflow. If Cloudflare Git
builds are also enabled for this Worker, disable their automatic deploy to
avoid duplicates. `BETTER_AUTH_URL` and `CORS_ALLOWED_ORIGINS` are configured
in `wrangler.jsonc`.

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
