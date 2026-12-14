import { query } from "@/lib/db";
import { handle, ok } from "@/lib/http";
import { aiConfig } from "@/lib/ai";
import { getCronKey } from "@/lib/queries";

/** Setup status for the Settings screen. */
export const GET = handle(async (req: Request) => {
  const [[subs], key] = await Promise.all([
    query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM push_subscriptions`),
    getCronKey(),
  ]);
  const ai = aiConfig();
  return ok({
    subscriptions: subs.n,
    cronUrl: `${new URL(req.url).origin}/api/cron?key=${key}`,
    ai: { configured: Boolean(ai.apiKey), model: ai.chatModel },
  });
});
