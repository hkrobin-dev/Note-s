import { BadRequest, isDate, str } from "./http";

export const PROJECT_STATUSES = ["planning", "active", "paused", "done"] as const;

export function parseProject(b: Record<string, unknown>, partial = false) {
  const out: Record<string, unknown> = {};
  if (!partial || "name" in b) {
    const name = str(b.name, 120).trim();
    if (!name) throw new BadRequest("Give the project a name");
    out.name = name;
  }
  if ("emoji" in b) out.emoji = str(b.emoji, 16) || "🚀";
  if ("color" in b) out.color = /^#[0-9a-f]{6}$/i.test(str(b.color)) ? str(b.color) : "#a78bfa";
  if ("description" in b) out.description = str(b.description, 5000);
  if ("status" in b) {
    if (!(PROJECT_STATUSES as readonly string[]).includes(b.status as string)) throw new BadRequest("Unknown status");
    out.status = b.status;
  }
  if ("startDate" in b) out.start_date = isDate(b.startDate) ? b.startDate : null;
  if ("dueDate" in b) out.due_date = isDate(b.dueDate) ? b.dueDate : null;
  if ("pageId" in b) out.page_id = Number(b.pageId) > 0 ? Number(b.pageId) : null;
  return out;
}
