import { query } from "@/lib/db";
import { handle, isDate, ok, readJson } from "@/lib/http";
import { parseHabit } from "@/lib/habits";
import { HABIT_COLS } from "@/lib/queries";

export const GET = handle(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const all = sp.get("all") === "1";
  const [habits, logs] = await Promise.all([
    query(`SELECT ${HABIT_COLS} FROM habits ${all ? "" : "WHERE NOT archived"} ORDER BY archived, id`),
    query(
      `SELECT habit_id AS "habitId", to_char(date, 'YYYY-MM-DD') AS date, count FROM habit_logs
       WHERE date >= $1 ORDER BY date`,
      [isDate(from) ? from : "1970-01-01"]
    ),
  ]);
  return ok({ habits, logs });
});

export const POST = handle(async (req: Request) => {
  const h = parseHabit(await readJson(req));
  const [row] = await query(
    `INSERT INTO habits (name, emoji, color, kind, days, target, remind_time)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${HABIT_COLS}`,
    [h.name, h.emoji ?? "✨", h.color ?? "#a78bfa", h.kind ?? "build", h.days ?? [], h.target ?? 1, h.remind_time ?? null]
  );
  return ok(row, 201);
});
