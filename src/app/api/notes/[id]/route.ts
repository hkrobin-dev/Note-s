import { query } from "@/lib/db";
import { fail, handle, idParam, ok, readJson, str } from "@/lib/http";

import { NOTE_COLS as COLS } from "@/lib/queries";
type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const b = await readJson(req);
  const [row] = await query(
    `UPDATE notes SET
       title = COALESCE($2, title),
       body = COALESCE($3, body),
       mood = CASE WHEN $4::boolean THEN $5 ELSE mood END,
       pinned = COALESCE($6, pinned),
       updated_at = now()
     WHERE id = $1 RETURNING ${COLS}`,
    [
      id,
      typeof b.title === "string" ? str(b.title, 300) : null,
      typeof b.body === "string" ? str(b.body) : null,
      "mood" in b,
      str(b.mood, 16) || null,
      typeof b.pinned === "boolean" ? b.pinned : null,
    ]
  );
  return row ? ok(row) : fail("Note not found", 404);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  await query(`DELETE FROM notes WHERE id = $1`, [id]);
  return ok({ ok: true });
});
