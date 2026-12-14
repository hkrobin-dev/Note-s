import { query } from "@/lib/db";
import { fail, handle, idParam, ok, readJson } from "@/lib/http";
import { parseProject } from "@/lib/projects";
import { PROJECT_COLS } from "@/lib/queries";
import { listTasks } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };
const COLUMNS = ["name", "emoji", "color", "description", "status", "start_date", "due_date", "page_id"];

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const [project] = await query(`SELECT ${PROJECT_COLS} FROM projects p WHERE p.id = $1`, [id]);
  if (!project) return fail("Project not found", 404);
  return ok({ ...project, tasks: await listTasks(id) });
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const p = parseProject(await readJson(req), true);
  const keys = COLUMNS.filter((k) => k in p);
  if (!keys.length) return fail("Nothing to update");
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const rows = await query(`UPDATE projects SET ${sets} WHERE id = $1 RETURNING id`, [id, ...keys.map((k) => p[k])]);
  if (!rows.length) return fail("Project not found", 404);
  const [full] = await query(`SELECT ${PROJECT_COLS} FROM projects p WHERE p.id = $1`, [id]);
  return ok(full);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await query(`DELETE FROM projects WHERE id = $1`, [idParam((await ctx.params).id)]);
  return ok({ ok: true });
});
