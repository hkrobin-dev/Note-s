import { query } from "@/lib/db";
import { handle, ok, readJson } from "@/lib/http";
import { parseProject } from "@/lib/projects";
import { PROJECT_COLS } from "@/lib/queries";

export const GET = handle(async () =>
  ok(
    await query(
      `SELECT ${PROJECT_COLS},
         COUNT(t.id)::int AS "taskCount",
         COUNT(t.id) FILTER (WHERE t.done)::int AS "doneCount",
         COUNT(t.id) FILTER (WHERE t.status = 'doing')::int AS "doingCount"
       FROM projects p LEFT JOIN tasks t ON t.project_id = p.id
       GROUP BY p.id
       ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'planning' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END,
                p.due_date NULLS LAST, p.created_at DESC`
    )
  )
);

export const POST = handle(async (req: Request) => {
  const p = parseProject(await readJson(req));
  const [row] = await query<{ id: number }>(
    `INSERT INTO projects (name, emoji, color, description, status, start_date, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [p.name, p.emoji ?? "🚀", p.color ?? "#a78bfa", p.description ?? "", p.status ?? "active", p.start_date ?? null, p.due_date ?? null]
  );
  const [full] = await query(`SELECT ${PROJECT_COLS} FROM projects p WHERE p.id = $1`, [row.id]);
  return ok(full, 201);
});
