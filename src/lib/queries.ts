import { randomBytes } from "node:crypto";
import { query } from "./db";
import { BadRequest, isDate, str } from "./http";

export const NOTE_COLS = `id, title, body, mood, pinned, created_at AS "createdAt", updated_at AS "updatedAt"`;
export const TX_COLS = `id, type, amount::float8 AS amount, category, note, to_char(date, 'YYYY-MM-DD') AS date`;
/** Task columns; always query tasks with alias `t`. */
export const TASK_COLS = `t.id, t.title, t.done, to_char(t.due, 'YYYY-MM-DD') AS due, t.created_at AS "createdAt",
  t.done_at AS "doneAt", t.project_id AS "projectId", t.status, t.priority, t.notes`;
export const PROJECT_COLS = `p.id, p.name, p.emoji, p.color, p.description, p.status,
  to_char(p.start_date, 'YYYY-MM-DD') AS "startDate", to_char(p.due_date, 'YYYY-MM-DD') AS "dueDate",
  p.page_id AS "pageId", p.created_at AS "createdAt"`;
export const HABIT_COLS = `id, name, emoji, color, kind, days, target, remind_time AS "remindTime", archived, created_at AS "createdAt"`;

export function parseTx(b: Record<string, unknown>) {
  const type = b.type === "income" ? "income" : b.type === "expense" ? "expense" : null;
  const amount = Number(b.amount);
  if (!type) throw new BadRequest("Type must be expense or income");
  if (!Number.isFinite(amount) || amount <= 0) throw new BadRequest("Enter an amount above 0");
  if (amount > 999_999_999_999) throw new BadRequest("Amount is too large");
  if (!isDate(b.date)) throw new BadRequest("Pick a valid date");
  const category = str(b.category, 40) || "Other";
  return [type, Math.round(amount * 100) / 100, category, str(b.note, 500), b.date] as const;
}

export const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/* ---------------- settings ---------------- */

export const DEFAULT_SETTINGS = {
  name: "",
  currency: "৳",
  monthlyBudget: "0",
  timezone: "Asia/Dhaka",
  notifyHabits: "1",
  notifyTasks: "1",
  morningTime: "08:00",
  notifySummary: "1",
  summaryTime: "21:00",
  notifyBudget: "1",
};
export type Settings = typeof DEFAULT_SETTINGS;
const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

export async function getSettings(): Promise<Settings> {
  const rows = await query<{ key: string; value: string }>(`SELECT key, value FROM settings WHERE key NOT LIKE '\\_%'`);
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) if ((KEYS as string[]).includes(r.key)) out[r.key as keyof Settings] = r.value;
  return out;
}

function validTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function saveSettings(b: Record<string, unknown>) {
  for (const key of KEYS) {
    if (!(key in b)) continue;
    let value = str(b[key], 60).trim();
    if (key === "monthlyBudget") {
      const n = Number(value);
      value = Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100) : "0";
    }
    if (key === "currency" && !value) value = DEFAULT_SETTINGS.currency;
    if (key === "timezone" && !validTimezone(value)) continue;
    if ((key === "morningTime" || key === "summaryTime") && !isTime(value)) continue;
    if (key.startsWith("notify")) value = value === "1" || value === "true" ? "1" : "0";
    await query(
      `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, value]
    );
  }
  return getSettings();
}

/** Private values kept in the settings table (keys start with "_"); created on first use. */
export async function getSecret(key: string, create: () => string): Promise<string> {
  const [row] = await query<{ value: string }>(`SELECT value FROM settings WHERE key = $1`, [key]);
  if (row) return row.value;
  await query(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`, [key, create()]);
  const [again] = await query<{ value: string }>(`SELECT value FROM settings WHERE key = $1`, [key]);
  return again.value;
}

export const getCronKey = () => getSecret("_cronKey", () => randomBytes(18).toString("base64url"));

/* ---------------- time in the user's timezone ---------------- */

export function localNow(timezone: string) {
  const tz = validTimezone(timezone) ? timezone : "UTC";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hour12: false,
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  const hour = parts.hour === "24" ? "00" : parts.hour;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    month: `${parts.year}-${parts.month}`,
    time: `${hour}:${parts.minute}`,
    weekday,
  };
}
