import { query } from "./db";
import { BadRequest, isDate, str } from "./http";
import { TASK_COLS } from "./queries";

export const STATUSES = ["todo", "doing", "done"] as const;
export const PRIORITIES = ["low", "normal", "high"] as const;

const pick = <T extends readonly string[]>(list: T, v: unknown): T[number] | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T[number]) : null;

const SELECT = `SELECT ${TASK_COLS}, pr.name AS "projectName", pr.emoji AS "projectEmoji"
  FROM tasks t LEFT JOIN projects pr ON pr.id = t.project_id`;

export async function listTasks(projectId?: number) {
  if (projectId) {
    return query(`${SELECT} WHERE t.project_id = $1 ORDER BY t.due NULLS LAST, t.created_at`, [projectId]);
  }
  return query(
    `${SELECT} WHERE NOT t.done OR t.done_at > now() - interval '60 days'
     ORDER BY t.done, t.due NULLS LAST, t.created_at DESC LIMIT 500`
  );
}

export async function getTask(id: number) {
  const [row] = await query(`${SELECT} WHERE t.id = $1`, [id]);
  return row;
}

export async function createTask(b: Record<string, unknown>) {
  const title = str(b.title, 300).trim();
  if (!title) throw new BadRequest("Task needs a title");
  const status = pick(STATUSES, b.status) ?? "todo";
  const projectId = Number(b.projectId) > 0 ? Number(b.projectId) : null;
  const [row] = await query<{ id: number }>(
    `INSERT INTO tasks (title, due, project_id, status, done, done_at, priority, notes)
     VALUES ($1, $2, $3, $4, $4 = 'done', CASE WHEN $4 = 'done' THEN now() END, $5, $6) RETURNING id`,
    [title, isDate(b.due) ? b.due : null, projectId, status, pick(PRIORITIES, b.priority) ?? "normal", str(b.notes, 5000)]
  );
  return getTask(row.id);
}

export async function updateTask(id: number, b: Record<string, unknown>) {
  const title = typeof b.title === "string" ? str(b.title, 300).trim() || null : null;
  const status = pick(STATUSES, b.status);
  const done = typeof b.done === "boolean" ? b.done : null;
  const rows = await query(
    `UPDATE tasks SET
       title = COALESCE($2, title),
       status = CASE
         WHEN $3::text IS NOT NULL THEN $3::text
         WHEN $4::boolean IS TRUE THEN 'done'
         WHEN $4::boolean IS FALSE AND status = 'done' THEN 'todo'
         ELSE status END,
       done = CASE
         WHEN $3::text IS NOT NULL THEN $3::text = 'done'
         WHEN $4::boolean IS NOT NULL THEN $4::boolean
         ELSE done END,
       due = CASE WHEN $5::boolean THEN $6::date ELSE due END,
       priority = COALESCE($7, priority),
       notes = COALESCE($8, notes),
       project_id = CASE WHEN $9::boolean THEN $10::int ELSE project_id END
     WHERE id = $1 RETURNING id`,
    [
      id,
      title,
      status,
      done,
      "due" in b,
      isDate(b.due) ? b.due : null,
      pick(PRIORITIES, b.priority),
      typeof b.notes === "string" ? str(b.notes, 5000) : null,
      "projectId" in b,
      Number(b.projectId) > 0 ? Number(b.projectId) : null,
    ]
  );
  if (!rows.length) return null;
  await query(
    `UPDATE tasks SET done_at = CASE WHEN done THEN COALESCE(done_at, now()) ELSE NULL END WHERE id = $1`,
    [id]
  );
  return getTask(id);
}
