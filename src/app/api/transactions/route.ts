import { after } from "next/server";
import { checkBudget } from "@/lib/notify";
import { query } from "@/lib/db";
import { BadRequest, handle, isMonth, monthRange, ok, readJson } from "@/lib/http";
import { parseTx, TX_COLS } from "@/lib/queries";

export const GET = handle(async (req: Request) => {
  const month = new URL(req.url).searchParams.get("month");
  if (!isMonth(month)) throw new BadRequest("month=YYYY-MM is required");
  const [from, to] = monthRange(month);
  const rows = await query(
    `SELECT ${TX_COLS} FROM transactions WHERE date >= $1 AND date < $2 ORDER BY date DESC, id DESC`,
    [from, to]
  );
  return ok(rows);
});

export const POST = handle(async (req: Request) => {
  const values = parseTx(await readJson(req));
  const [row] = await query(
    `INSERT INTO transactions (type, amount, category, note, date) VALUES ($1, $2, $3, $4, $5)
     RETURNING ${TX_COLS}`,
    [...values]
  );
  if (values[0] === "expense") after(() => checkBudget(new URL(req.url).origin).catch(console.error));
  return ok(row, 201);
});
