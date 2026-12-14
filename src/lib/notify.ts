import { query } from "./db";
import { getSettings, localNow, type Settings } from "./queries";
import { sendOnce } from "./push";

type Now = ReturnType<typeof localNow>;

function fmtMoney(n: number, currency: string) {
  return `${currency}${Math.round(n).toLocaleString("en-US")}`;
}

async function hasSubscribers() {
  const [row] = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM push_subscriptions`);
  return row.n > 0;
}

/** Runs every few minutes from the cron endpoint. Each message is sent at most once. */
export async function runChecks(origin: string) {
  const sent: string[] = [];
  if (!(await hasSubscribers())) return { sent, skipped: "no phone subscribed" };

  const s = await getSettings();
  const now = localNow(s.timezone);

  if (s.notifyHabits === "1") sent.push(...(await habitReminders(now, origin)));
  if (s.notifyTasks === "1" && now.time >= s.morningTime) {
    if (await morningTasks(now, origin)) sent.push("tasks");
  }
  if (s.notifySummary === "1" && now.time >= s.summaryTime) {
    if (await dailySummary(s, now, origin)) sent.push("summary");
  }
  const budget = await checkBudget(origin, s, now);
  if (budget) sent.push(budget);

  await query(`DELETE FROM notification_log WHERE sent_at < now() - interval '90 days'`);
  return { sent, localTime: `${now.date} ${now.time}`, timezone: s.timezone };
}

async function habitReminders(now: Now, origin: string) {
  const due = await query<{ id: number; name: string; emoji: string; target: number; count: number }>(
    `SELECT h.id, h.name, h.emoji, h.target, COALESCE(l.count, 0) AS count
     FROM habits h LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.date = $1
     WHERE NOT h.archived AND h.kind = 'build' AND h.remind_time IS NOT NULL AND h.remind_time <= $2
       AND (cardinality(h.days) = 0 OR $3 = ANY(h.days))
       AND COALESCE(l.count, 0) < h.target`,
    [now.date, now.time, now.weekday]
  );
  const sent: string[] = [];
  for (const h of due) {
    const ok = await sendOnce(
      `habit:${h.id}:${now.date}`,
      {
        title: `${h.emoji} ${h.name}`,
        body: h.target > 1 ? `${h.count}/${h.target} done today — keep going!` : "Time for your habit. Tap to check it off ✅",
        url: "/habits",
        tag: `habit-${h.id}`,
      },
      origin
    );
    if (ok) sent.push(`habit:${h.id}`);
  }
  return sent;
}

async function morningTasks(now: Now, origin: string) {
  const tasks = await query<{ title: string; due: string }>(
    `SELECT title, to_char(due, 'YYYY-MM-DD') AS due FROM tasks
     WHERE NOT done AND due IS NOT NULL AND due <= $1 ORDER BY due, id LIMIT 20`,
    [now.date]
  );
  if (!tasks.length) return false;
  const overdue = tasks.filter((t) => t.due < now.date).length;
  const today = tasks.length - overdue;
  const parts = [today && `${today} due today`, overdue && `${overdue} overdue`].filter(Boolean).join(" · ");
  return sendOnce(
    `tasks:${now.date}`,
    {
      title: `📋 ${parts}`,
      body: tasks.slice(0, 4).map((t) => `• ${t.title}`).join("\n"),
      url: "/tasks",
      tag: "tasks",
    },
    origin
  );
}

async function dailySummary(s: Settings, now: Now, origin: string) {
  const [[spent], [habits], [notes]] = await Promise.all([
    query<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM transactions WHERE type = 'expense' AND date = $1`,
      [now.date]
    ),
    query<{ scheduled: number; done: number }>(
      `SELECT COUNT(*)::int AS scheduled,
              COUNT(*) FILTER (WHERE COALESCE(l.count, 0) >= h.target)::int AS done
       FROM habits h LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.date = $1
       WHERE NOT h.archived AND h.kind = 'build' AND (cardinality(h.days) = 0 OR $2 = ANY(h.days))`,
      [now.date, now.weekday]
    ),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM notes WHERE (created_at AT TIME ZONE $2)::date = $1::date`,
      [now.date, s.timezone]
    ),
  ]);
  const lines = [
    `💸 Spent today: ${fmtMoney(spent.total, s.currency)}`,
    habits.scheduled ? `🔥 Habits: ${habits.done}/${habits.scheduled} done` : null,
    notes.n ? `📝 ${notes.n} note${notes.n > 1 ? "s" : ""} written` : "📝 No note yet — how was your day?",
  ].filter(Boolean);
  return sendOnce(
    `summary:${now.date}`,
    { title: "🌙 Your day in review", body: lines.join("\n"), url: notes.n ? "/" : "/notes", tag: "summary" },
    origin
  );
}

/** Also called right after an expense is saved, so the warning is instant. */
export async function checkBudget(origin: string, settings?: Settings, now?: Now) {
  const s = settings ?? (await getSettings());
  if (s.notifyBudget !== "1") return null;
  const budget = Number(s.monthlyBudget) || 0;
  if (budget <= 0) return null;
  if (!settings && !(await hasSubscribers())) return null;
  const n = now ?? localNow(s.timezone);
  const [row] = await query<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM transactions
     WHERE type = 'expense' AND to_char(date, 'YYYY-MM') = $1`,
    [n.month]
  );
  const used = row.total / budget;
  if (used >= 1) {
    const ok = await sendOnce(
      `budget100:${n.month}`,
      {
        title: "🚨 Monthly budget reached",
        body: `You've spent ${fmtMoney(row.total, s.currency)} of ${fmtMoney(budget, s.currency)} this month.`,
        url: "/money",
        tag: "budget",
      },
      origin
    );
    return ok ? "budget100" : null;
  }
  if (used >= 0.8) {
    const ok = await sendOnce(
      `budget80:${n.month}`,
      {
        title: "⚠️ 80% of budget used",
        body: `${fmtMoney(budget - row.total, s.currency)} left for the rest of the month.`,
        url: "/money",
        tag: "budget",
      },
      origin
    );
    return ok ? "budget80" : null;
  }
  return null;
}
