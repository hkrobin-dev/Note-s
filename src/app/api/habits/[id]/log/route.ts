import { query } from "@/lib/db";
import { BadRequest, handle, idParam, isDate, ok, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

/** Set how many times a habit was done (or slipped, for quit habits) on a date. 0 removes the log. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const b = await readJson(req);
  if (!isDate(b.date)) throw new BadRequest("Pick a valid date");
  const count = Math.max(0, Math.min(50, Math.round(Number(b.count) || 0)));
  if (count === 0) {
    await query(`DELETE FROM habit_logs WHERE habit_id = $1 AND date = $2`, [id, b.date]);
  } else {
    await query(
      `INSERT INTO habit_logs (habit_id, date, count) VALUES ($1, $2, $3)
       ON CONFLICT (habit_id, date) DO UPDATE SET count = EXCLUDED.count`,
      [id, b.date, count]
    );
  }
  return ok({ habitId: id, date: b.date, count });
});
