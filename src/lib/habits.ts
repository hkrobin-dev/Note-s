import { BadRequest, str } from "./http";
import { isTime } from "./queries";

export function parseHabit(b: Record<string, unknown>, partial = false) {
  const out: Record<string, unknown> = {};
  if (!partial || "name" in b) {
    const name = str(b.name, 80).trim();
    if (!name) throw new BadRequest("Give the habit a name");
    out.name = name;
  }
  if ("emoji" in b) out.emoji = str(b.emoji, 16) || "✨";
  if ("color" in b) out.color = /^#[0-9a-f]{6}$/i.test(str(b.color)) ? str(b.color) : "#a78bfa";
  if ("kind" in b) out.kind = b.kind === "quit" ? "quit" : "build";
  if ("days" in b) {
    const days = Array.isArray(b.days) ? b.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
    out.days = [...new Set(days)].sort();
    if ((out.days as number[]).length === 7) out.days = [];
  }
  if ("target" in b) out.target = Math.min(50, Math.max(1, Math.round(Number(b.target) || 1)));
  if ("remindTime" in b) out.remind_time = isTime(b.remindTime) ? b.remindTime : null;
  if ("archived" in b) out.archived = b.archived === true;
  return out;
}
