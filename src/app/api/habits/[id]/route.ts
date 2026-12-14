import { query } from "@/lib/db";
import { fail, handle, idParam, ok, readJson } from "@/lib/http";
import { parseHabit } from "@/lib/habits";
import { HABIT_COLS } from "@/lib/queries";

type Ctx = { params: Promise<{ id: string }> };
const COLUMNS = ["name", "emoji", "color", "kind", "days", "target", "remind_time", "archived"];

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const h = parseHabit(await readJson(req), true);
  const keys = COLUMNS.filter((k) => k in h);
  if (!keys.length) return fail("Nothing to update");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const [row] = await query(`UPDATE habits SET ${sets} WHERE id = $1 RETURNING ${HABIT_COLS}`, [
    id,
    ...keys.map((k) => h[k]),
  ]);
  return row ? ok(row) : fail("Habit not found", 404);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await query(`DELETE FROM habits WHERE id = $1`, [idParam((await ctx.params).id)]);
  return ok({ ok: true });
});
