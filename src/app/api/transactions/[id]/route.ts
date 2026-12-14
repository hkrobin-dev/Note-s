import { after } from "next/server";
import { checkBudget } from "@/lib/notify";
import { query } from "@/lib/db";
import { fail, handle, idParam, ok, readJson } from "@/lib/http";
import { parseTx, TX_COLS } from "@/lib/queries";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  const values = parseTx(await readJson(req));
  const [row] = await query(
    `UPDATE transactions SET type = $2, amount = $3, category = $4, note = $5, date = $6
     WHERE id = $1 RETURNING ${TX_COLS}`,
    [id, ...values]
  );
  if (row && values[0] === "expense") after(() => checkBudget(new URL(req.url).origin).catch(console.error));
  return row ? ok(row) : fail("Entry not found", 404);
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = idParam((await ctx.params).id);
  await query(`DELETE FROM transactions WHERE id = $1`, [id]);
  return ok({ ok: true });
});
