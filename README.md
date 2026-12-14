# My Daily Notes

A personal, single-user life app: **notes, money, habits, Notion-style pages, projects, tasks, an AI assistant (RAG) and phone notifications**.
It's a single Next.js app with the UI and API together, so it deploys to Vercel as one project. It's mobile-first with a glass look and installs like an app.

## What's inside

| Area | What it does |
|---|---|
| **Home** | Balance, budget, today's habits (tap to check), projects, to-dos, notes, and an "Ask AI" bar |
| **Habits** | Build habits (daily/specific weekdays, N times a day, reminder time) and **quit** habits (days clean, slips). Streaks, best streak, 30-day rate, 12-week heatmap, archive |
| **Money** | Expenses and income, categories, month switcher, category breakdown, monthly budget |
| **Notes** | Quick journal notes with mood, pin and search |
| **Pages** | Notion-style nested pages: headings, to-dos, bullets, numbers, quotes, callouts, code, dividers, `/` menu, markdown shortcuts (`#`, `-`, `[]`, `>`, `---`), a mobile block toolbar, templates (journal, project plan, meeting, reading list), autosave |
| **Projects** | Status, start/deadline, progress ring, kanban **board** (To do / Doing / Done), **timeline**, and a linked **plan page** |
| **Tasks** | All tasks with due dates, priority, notes and project |
| **Ask AI** | RAG over everything you've tracked. Hybrid search (Postgres full-text plus NVIDIA embeddings, cached in the DB) and live facts (money by month, habit streaks, projects), with streamed answers that cite sources |
| **Notifications** | Web Push to your phone: habit reminders, tasks due (morning), daily summary (evening), budget 80%/100% |

## Deploy to Vercel

1. Push this repo to GitHub, then in Vercel choose **Add New → Project →** import it (keep the defaults).
2. Add **Environment Variables**:
   - `APP_PASSWORD`: your login password
   - `NVIDIA_API_KEY`: from https://build.nvidia.com (for Ask AI)
3. Deploy. Then go to **Storage → Create Database → Neon** and connect it (this adds `DATABASE_URL`) → **Redeploy**.
4. Open the site on your Android phone in Chrome → **⋮ → Install app**.

Tables create themselves on first use; there are no migrations.

### Turn on notifications (one time)

1. In the app: **Space → Settings → Turn on notifications** → Allow → **Send test**.
2. Timed reminders need a ping every 5 minutes (Vercel's free plan only runs cron once a day):
   open **Reminder timer setup** in Settings, copy the URL, and create a free job at **cron-job.org** with that URL, every 5 minutes.
   Keep that URL private: it contains a secret key.
   (Optional backup: set `CRON_SECRET` in Vercel and `vercel.json` will also run it daily.)

## Environment variables

| Name | Required | What it is |
|---|---|---|
| `DATABASE_URL` | yes | Postgres (Neon). Added by Vercel Storage |
| `APP_PASSWORD` | yes | Your login password |
| `NVIDIA_API_KEY` | for AI | NVIDIA NIM key (server only) |
| `NVIDIA_CHAT_MODEL` / `NVIDIA_EMBED_MODEL` | no | Model overrides (defaults: `nvidia/nemotron-3.5-bolt-e4b`, `nvidia/nemotron-3.5-embed-1b`) |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_CHAT_MODEL` / `AI_EMBED_MODEL` | no | Use any OpenAI-compatible provider instead |
| `AI_EMBEDDINGS=off` | no | Keyword search only (no embedding calls) |
| `AUTH_SECRET` | no | Cookie signing secret (derived from the password if empty) |
| `CRON_SECRET` | no | Lets Vercel's daily cron call `/api/cron` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | no | Push keys; auto-generated if not set |

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL and APP_PASSWORD (+ NVIDIA_API_KEY)
npm run dev                  # http://localhost:3000
```

## Code map

```
src/
  app/(app)/          Home, habits, money, notes, pages/[id], projects/[id], tasks, ask, space, settings
  app/login/          password screen
  app/api/            REST routes (+ /api/ask streaming, /api/cron, /api/push/*)
  components/         AppShell (nav + quick add), BlockEditor, sheets, rows
  lib/
    db.ts             Postgres pool + automatic table creation
    rag.ts / ai.ts    retrieval + NVIDIA client (streaming, embeddings)
    notify.ts / push.ts  reminder rules + Web Push
    habit-stats.ts    streak math (shared client/server)
  proxy.ts            login protection for every page and API (except /api/cron, key-protected)
public/sw.js          service worker for push notifications
```

Backup: **Settings → Download backup** exports everything as JSON.
