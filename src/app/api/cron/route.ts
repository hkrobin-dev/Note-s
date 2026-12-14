import { fail, handle, ok } from "@/lib/http";
import { runChecks } from "@/lib/notify";
import { getCronKey } from "@/lib/queries";

/**
 * Call every 5 minutes (e.g. from cron-job.org) with ?key=<cron key from Settings>.
 * Vercel Cron can also call it with "Authorization: Bearer $CRON_SECRET".
 * Not behind the login cookie (see proxy.ts) — protected by the key instead.
 */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const bearer = req.headers.get("authorization");
  const envOk = Boolean(process.env.CRON_SECRET) && bearer === `Bearer ${process.env.CRON_SECRET}`;
  const keyOk = url.searchParams.get("key") === (await getCronKey());
  if (!envOk && !keyOk) return fail("Invalid cron key", 401);
  return ok(await runChecks(url.origin));
});
