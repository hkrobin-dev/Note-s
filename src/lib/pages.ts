import { BadRequest, str } from "./http";

export const BLOCK_TYPES = ["p", "h1", "h2", "h3", "todo", "bullet", "number", "quote", "callout", "code", "divider"] as const;
export type Block = { id: string; type: (typeof BLOCK_TYPES)[number]; text: string; checked?: boolean };

export function parseBlocks(v: unknown): Block[] {
  if (!Array.isArray(v)) throw new BadRequest("blocks must be a list");
  if (v.length > 2000) throw new BadRequest("Page is too long");
  return v.map((raw, i) => {
    const b = (raw ?? {}) as Record<string, unknown>;
    const type = (BLOCK_TYPES as readonly string[]).includes(b.type as string) ? (b.type as Block["type"]) : "p";
    const block: Block = { id: str(b.id, 40) || `b${i}${Date.now().toString(36)}`, type, text: str(b.text, 20000) };
    if (type === "todo") block.checked = b.checked === true;
    return block;
  });
}

export function plainText(title: string, blocks: Block[]) {
  return [title, ...blocks.map((b) => (b.type === "todo" ? `[${b.checked ? "x" : " "}] ${b.text}` : b.text))]
    .filter(Boolean)
    .join("\n")
    .slice(0, 100000);
}

export const PAGE_LIST_COLS = `id, parent_id AS "parentId", title, icon, updated_at AS "updatedAt"`;
export const PAGE_COLS = `${PAGE_LIST_COLS}, blocks, created_at AS "createdAt"`;
