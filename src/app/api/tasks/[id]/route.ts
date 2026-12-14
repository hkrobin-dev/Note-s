import { query } from "@/lib/db";
import { fail, handle, idParam, ok, readJson } from "@/lib/http";
import { updateTask } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const row = await updateTask(idParam((await ctx.params).id), await readJson(req));
  return row ? ok(row) : fail("Task not found", 404);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await query(`DELETE FROM tasks WHERE id = $1`, [idParam((await ctx.params).id)]);
  return ok({ ok: true });
});
