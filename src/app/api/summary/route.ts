import { query } from "@/lib/db";
import { BadRequest, handle, isDate, isMonth, monthRange, ok } from "@/lib/http";
import { getSettings, HABIT_COLS, NOTE_COLS, PROJECT_COLS, TASK_COLS } from "@/lib/queries";

/** Everything the Home screen needs in one round trip. */
export const GET = handle(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const month = sp.get("month");
  const today = sp.get("today");
  if (!isMonth(month) || !isDate(today)) throw new BadRequest("month and today are required");
  const [from, to] = monthRange(month);

  const [totals, byCategory, todaySpent, notes, tasks, habits, habitLogs, projects, settings] = await Promise.all([
    query<{ type: string; total: number }>(
      `SELECT type, COALESCE(SUM(amount), 0)::float8 AS total FROM transactions
       WHERE date >= $1 AND date < $2 GROUP BY type`,
      [from, to]
    ),
    query<{ category: string; total: number }>(
      `SELECT category, SUM(amount)::float8 AS total FROM transactions
       WHERE type = 'expense' AND date >= $1 AND date < $2
       GROUP BY category ORDER BY total DESC`,
      [from, to]
    ),
    query<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM transactions WHERE type = 'expense' AND date = $1`,
      [today]
    ),
    query(`SELECT ${NOTE_COLS} FROM notes ORDER BY pinned DESC, updated_at DESC LIMIT 4`),
    query(
      `SELECT ${TASK_COLS}, pr.name AS "projectName", pr.emoji AS "projectEmoji"
       FROM tasks t LEFT JOIN projects pr ON pr.id = t.project_id WHERE NOT t.done
       ORDER BY t.due NULLS LAST, t.created_at DESC LIMIT 6`
    ),
    query(`SELECT ${HABIT_COLS} FROM habits WHERE NOT archived ORDER BY id`),
    query(
      `SELECT habit_id AS "habitId", to_char(date, 'YYYY-MM-DD') AS date, count FROM habit_logs WHERE date = $1`,
      [today]
    ),
    query(
      `SELECT ${PROJECT_COLS}, COUNT(t.id)::int AS "taskCount", COUNT(t.id) FILTER (WHERE t.done)::int AS "doneCount"
       FROM projects p LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.status IN ('active', 'planning') GROUP BY p.id ORDER BY p.due_date NULLS LAST LIMIT 3`
    ),
    getSettings(),
  ]);

  return ok({
    income: totals.find((t) => t.type === "income")?.total ?? 0,
    expense: totals.find((t) => t.type === "expense")?.total ?? 0,
    todaySpent: todaySpent[0]?.total ?? 0,
    byCategory,
    notes,
    tasks,
    habits,
    habitLogs,
    projects,
    settings,
  });
});
