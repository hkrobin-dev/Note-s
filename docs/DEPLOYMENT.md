# My Life OS — one Vercel project + Neon

The whole app deploys as **one Vercel project with one deployment and one URL**.
There are no Vercel Services and no `BACKEND_URL` binding — a single Next.js
project serves both the UI and the API.

```
Browser
  └─ https://<app>.vercel.app
       ├─ /, /login, /<page>   → Next.js App Router (UI)
       └─ /api/*               → Pages Router catch-all → Express app
                                    └─ Neon PostgreSQL (Prisma + pgvector)
```

- Vercel **Root Directory:** `frontend`
- `frontend/package.json` `prebuild` generates the Prisma client and copies
  `backend/src` into `frontend/.backend-runtime/` so the Express API is bundled
  into the same deployment.
- `frontend/vercel.json` defines `/health` and `/auth` rewrites, the daily cron,
  and the 60-second function timeout.
- Uploaded file bytes are stored in the `StoredFile.data` `BYTEA` column in
  Neon (the serverless filesystem is read-only/ephemeral). Keep
  `MAX_FILE_SIZE_MB=4` because Vercel has a 4.5 MB request-body limit.

> This project is for **one private user**. Keep `AUTH_ENFORCE=true` and use a
> single account. Never expose it publicly in demo mode.

## 1. Create the Neon database

1. Create a Neon project (Postgres 16).
2. Enable pgvector (the baseline migration also does this):
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
3. Copy the **pooled** connection string (contains `-pooler` and
   `sslmode=require`). Use it as `DATABASE_URL`.

## 2. Apply migrations

```bash
cd backend
npx prisma migrate deploy
```

Migration order: `20261101000000_init` (baseline), the two RAG/pgvector
migrations, then `20261120000000_add_stored_file_data`.

If the database was previously created with `prisma db push`, baseline it:

```bash
npx prisma migrate resolve --applied 20261101000000_init
```

Seed the demo user/categories/tags (optional):

```bash
cd backend && npx prisma db seed
```

## 3. Deploy to Vercel

1. Import the repository.
2. Set **Root Directory** to `frontend`. Framework: **Next.js**. Build command:
   `npm run build`. There must be **no** root-level `vercel.json` with a
   `services` block — that is what produces multiple builds/deployments.
3. Add these Environment Variables (all environments):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `JWT_SECRET` | long random string |
| `JWT_ACCESS_TTL` | `15m` (short-lived access token) |
| `JWT_REFRESH_TTL` | `7d` (keeps you logged in while you work) |
| `AUTH_ENFORCE` | `true` |
| `CRON_SECRET` | long random string (different from JWT secret) |
| `FRONTEND_URL` | `https://<your-app>.vercel.app` |
| `MAX_FILE_SIZE_MB` | `4` |
| `APP_TIMEZONE` | `Asia/Dhaka` |
| `APP_CURRENCY` | `BDT` |
| `AI_PROVIDER` | `nvidia` (Ollama is not available on Vercel) |
| `NVIDIA_API_KEY` | your NVIDIA NIM key (keep secret) |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` |

Do **not** set `NEXT_PUBLIC_API_URL` or `BACKEND_URL` in production. The browser
uses same-origin `/api/*` requests, and the client refreshes expired sessions
automatically through `/api/auth/refresh`.

4. Deploy. Vercel performs **one build** for the project.

## 4. Verify

```bash
curl https://<your-app>.vercel.app/api/health
# {"status":"ok","service":"my-life-os-backend"}

curl https://<your-app>.vercel.app/health
# same response (rewrite to /api/health)

curl https://<your-app>.vercel.app/api/tasks
# 401 with AUTH_ENFORCE=true — log in first via /api/auth/login
```

Sign in at `/login`. Cookies are `httpOnly`, `sameSite=lax`, `secure` in
production. If an access token expires during work, the client silently
refreshes it instead of logging you out.

## 5. Scheduled reminders

`frontend/vercel.json` registers a daily cron at `/api/cron/tick`. Vercel sends
`Authorization: Bearer $CRON_SECRET`; the endpoint rejects requests without a
matching secret. Hobby projects are limited to one cron run per day.

## 6. Local development

Two-server mode (recommended for day-to-day work):

```bash
# terminal 1
cd frontend && npm run dev     # http://localhost:3100
# terminal 2
cd backend && npm run dev      # http://localhost:4100
```

`frontend/.env.local` sets `NEXT_PUBLIC_API_URL=http://localhost:4100`, so the
UI calls the standalone API. `next.config.ts` also loads `backend/.env`, which
lets you test the same `/api/*` bridge locally:

```bash
cd frontend && npm run build && npm start
```

## 7. Notes / limitations

- `AUTH_ENFORCE=false` (demo mode) must never be used on a public deployment.
- AI features that use Ollama cannot run on Vercel; use `AI_PROVIDER=nvidia`.
- `frontend/.backend-runtime/` is a build artifact and is gitignored.
- Keep `frontend/vercel.json` as the only Vercel config. A root `vercel.json`
  with `services` creates multiple deployments and is not used by this app.
