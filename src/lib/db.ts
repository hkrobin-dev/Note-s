import { Pool } from "pg";

// One small pool per serverless instance (single user → tiny traffic).
// SSL is controlled by the connection string (Neon URLs include sslmode=require).
const globalForDb = globalThis as unknown as { mdnPool?: Pool; mdnSchema?: Promise<void> | null };

function getPool() {
  if (!globalForDb.mdnPool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is not set. Connect a Neon database in Vercel (Storage tab) or add DATABASE_URL."
      );
    }
    globalForDb.mdnPool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForDb.mdnPool;
}

/** Tables are created automatically on first use — no migrations to run. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS notes (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    mood TEXT,
    pinned BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    category TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions (date)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    done BOOLEAN NOT NULL DEFAULT false,
    due DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    done_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,

  /* ---- projects (tasks can belong to one) ---- */
  `CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    emoji TEXT NOT NULL DEFAULT '🚀',
    color TEXT NOT NULL DEFAULT '#a78bfa',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planning', 'active', 'paused', 'done')),
    start_date DATE,
    due_date DATE,
    page_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'todo'`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal'`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT ''`,
  `UPDATE tasks SET status = 'done' WHERE done AND status <> 'done'`,
  `CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks (project_id)`,

  /* ---- habits ---- */
  `CREATE TABLE IF NOT EXISTS habits (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    emoji TEXT NOT NULL DEFAULT '✨',
    color TEXT NOT NULL DEFAULT '#a78bfa',
    kind TEXT NOT NULL DEFAULT 'build' CHECK (kind IN ('build', 'quit')),
    days SMALLINT[] NOT NULL DEFAULT '{}',
    target INTEGER NOT NULL DEFAULT 1 CHECK (target BETWEEN 1 AND 50),
    remind_time TEXT,
    archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (habit_id, date)
  )`,

  /* ---- Notion-style pages ---- */
  `CREATE TABLE IF NOT EXISTS pages (
    id SERIAL PRIMARY KEY,
    parent_id INTEGER REFERENCES pages(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT '📄',
    blocks JSONB NOT NULL DEFAULT '[]',
    plain TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS pages_parent_idx ON pages (parent_id)`,

  /* ---- push notifications ---- */
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS notification_log (
    key TEXT PRIMARY KEY,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  /* ---- AI: cached embeddings keyed by content hash ---- */
  `CREATE TABLE IF NOT EXISTS ai_embeddings (
    hash TEXT PRIMARY KEY,
    embedding REAL[] NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

function ensureSchema() {
  if (!globalForDb.mdnSchema) {
    globalForDb.mdnSchema = (async () => {
      const pool = getPool();
      for (const stmt of SCHEMA) await pool.query(stmt);
    })().catch((err) => {
      globalForDb.mdnSchema = null; // retry on next request
      throw err;
    });
  }
  return globalForDb.mdnSchema;
}

/** Run a parameterised query ($1, $2 …) and return the rows. */
export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureSchema();
  const res = await getPool().query(text, params);
  return res.rows as T[];
}
