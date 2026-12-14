import { query } from "@/lib/db";
import { BadRequest, handle, ok, readJson, str } from "@/lib/http";

export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const sub = (b.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = str(sub.endpoint, 2000);
  const p256dh = str(sub.keys?.p256dh, 500);
  const auth = str(sub.keys?.auth, 500);
  if (!endpoint.startsWith("https://") || !p256dh || !auth) throw new BadRequest("Invalid push subscription");
  await query(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [endpoint, p256dh, auth]
  );
  return ok({ ok: true }, 201);
});

export const DELETE = handle(async (req: Request) => {
  const b = await readJson(req);
  await query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [str(b.endpoint, 2000)]);
  return ok({ ok: true });
});
