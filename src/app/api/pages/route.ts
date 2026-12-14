import { query } from "@/lib/db";
import { handle, ok, readJson, str } from "@/lib/http";
import { PAGE_COLS, PAGE_LIST_COLS, parseBlocks, plainText } from "@/lib/pages";

export const GET = handle(async () =>
  ok(await query(`SELECT ${PAGE_LIST_COLS} FROM pages ORDER BY updated_at DESC LIMIT 1000`))
);

export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const title = str(b.title, 300);
  const blocks = "blocks" in b ? parseBlocks(b.blocks) : [];
  const parentId = Number(b.parentId) > 0 ? Number(b.parentId) : null;
  const [row] = await query(
    `INSERT INTO pages (parent_id, title, icon, blocks, plain) VALUES ($1, $2, $3, $4, $5) RETURNING ${PAGE_COLS}`,
    [parentId, title, str(b.icon, 16) || "📄", JSON.stringify(blocks), plainText(title, blocks)]
  );
  return ok(row, 201);
});
