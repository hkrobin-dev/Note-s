import { query } from "@/lib/db";
import { BadRequest, fail, handle, idParam, ok, readJson, str } from "@/lib/http";
import { PAGE_COLS, PAGE_LIST_COLS, parseBlocks, plainText, type Block } from "@/lib/pages";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const [page] = await query(`SELECT ${PAGE_COLS} FROM pages WHERE id = $1`, [id]);
  if (!page) return fail("Page not found", 404);
  const [children, trail] = await Promise.all([
    query(`SELECT ${PAGE_LIST_COLS} FROM pages WHERE parent_id = $1 ORDER BY created_at`, [id]),
    query(
      `WITH RECURSIVE up AS (
         SELECT id, parent_id, title, icon, 0 AS depth FROM pages WHERE id = (SELECT parent_id FROM pages WHERE id = $1)
         UNION ALL
         SELECT p.id, p.parent_id, p.title, p.icon, up.depth + 1 FROM pages p JOIN up ON p.id = up.parent_id WHERE up.depth < 20
       ) SELECT id, title, icon FROM up ORDER BY depth DESC`,
      [id]
    ),
  ]);
  return ok({ ...page, children, trail });
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const b = await readJson(req);
  const [cur] = await query<{ title: string; blocks: Block[] }>(`SELECT title, blocks FROM pages WHERE id = $1`, [id]);
  if (!cur) return fail("Page not found", 404);

  const title = typeof b.title === "string" ? str(b.title, 300) : cur.title;
  const blocks = "blocks" in b ? parseBlocks(b.blocks) : cur.blocks;

  let parentChange = false;
  let parentId: number | null = null;
  if ("parentId" in b) {
    parentChange = true;
    parentId = Number(b.parentId) > 0 ? Number(b.parentId) : null;
    if (parentId) {
      // Refuse to move a page inside itself or one of its own sub-pages.
      const [loop] = await query(
        `WITH RECURSIVE down AS (
           SELECT id FROM pages WHERE id = $1
           UNION ALL SELECT p.id FROM pages p JOIN down ON p.parent_id = down.id
         ) SELECT 1 FROM down WHERE id = $2`,
        [id, parentId]
      );
      if (loop) throw new BadRequest("Can't move a page inside itself");
    }
  }

  const [row] = await query(
    `UPDATE pages SET title = $2, blocks = $3, plain = $4,
       icon = COALESCE($5, icon),
       parent_id = CASE WHEN $6::boolean THEN $7::int ELSE parent_id END,
       updated_at = now()
     WHERE id = $1 RETURNING ${PAGE_COLS}`,
    [id, title, JSON.stringify(blocks), plainText(title, blocks), typeof b.icon === "string" ? str(b.icon, 16) || null : null, parentChange, parentId]
  );
  return ok(row);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await query(`DELETE FROM pages WHERE id = $1`, [idParam((await ctx.params).id)]);
  return ok({ ok: true });
});
