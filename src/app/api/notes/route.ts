import { query } from "@/lib/db";
import { handle, ok, readJson, str } from "@/lib/http";

import { NOTE_COLS as COLS } from "@/lib/queries";

export const GET = handle(async (req: Request) => {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const rows = q
    ? await query(
        `SELECT ${COLS} FROM notes WHERE title ILIKE $1 OR body ILIKE $1
         ORDER BY pinned DESC, updated_at DESC LIMIT 300`,
        [`%${q}%`]
      )
    : await query(`SELECT ${COLS} FROM notes ORDER BY pinned DESC, updated_at DESC LIMIT 300`);
  return ok(rows);
});

export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const [row] = await query(
    `INSERT INTO notes (title, body, mood, pinned) VALUES ($1, $2, $3, $4) RETURNING ${COLS}`,
    [str(b.title, 300), str(b.body), str(b.mood, 16) || null, b.pinned === true]
  );
  return ok(row, 201);
});
