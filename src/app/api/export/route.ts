import { query } from "@/lib/db";
import { handle } from "@/lib/http";
import { getSettings, HABIT_COLS, NOTE_COLS, PROJECT_COLS, TASK_COLS, TX_COLS } from "@/lib/queries";
import { PAGE_COLS } from "@/lib/pages";

/** Full JSON backup of everything. */
export const GET = handle(async () => {
  const [notes, transactions, tasks, projects, habits, habitLogs, pages, settings] = await Promise.all([
    query(`SELECT ${NOTE_COLS} FROM notes ORDER BY id`),
    query(`SELECT ${TX_COLS} FROM transactions ORDER BY date, id`),
    query(`SELECT ${TASK_COLS} FROM tasks t ORDER BY t.id`),
    query(`SELECT ${PROJECT_COLS} FROM projects p ORDER BY p.id`),
    query(`SELECT ${HABIT_COLS} FROM habits ORDER BY id`),
    query(`SELECT habit_id AS "habitId", to_char(date, 'YYYY-MM-DD') AS date, count FROM habit_logs ORDER BY date`),
    query(`SELECT ${PAGE_COLS} FROM pages ORDER BY id`),
    getSettings(),
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(
    JSON.stringify(
      { exportedAt: new Date().toISOString(), settings, notes, transactions, tasks, projects, habits, habitLogs, pages },
      null,
      2
    ),
    {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="my-daily-notes-${stamp}.json"`,
      },
    }
  );
});
