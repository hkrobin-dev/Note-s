import * as webpush from "web-push";
import { query } from "./db";
import { getSecret } from "./queries";

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** VAPID keys: from env if set, otherwise generated once and stored in the database. */
export async function getVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const json = await getSecret("_vapid", () => JSON.stringify(webpush.generateVAPIDKeys()));
  return JSON.parse(json) as { publicKey: string; privateKey: string };
}

export async function sendToAll(payload: PushPayload, origin: string) {
  const keys = await getVapidKeys();
  const subject = process.env.VAPID_SUBJECT || (origin.startsWith("https://") ? origin : "mailto:owner@example.com");
  const subs = await query<{ endpoint: string; p256dh: string; auth: string }>(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions`
  );
  let sent = 0;
  let lastError = "";
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 60 * 60 * 6 }
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // Phone unsubscribed or reinstalled: forget this endpoint.
          await query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [s.endpoint]);
        } else {
          lastError = (err as Error).message;
          console.error("push failed", status, lastError);
        }
      }
    })
  );
  return { sent, total: subs.length, error: lastError };
}

/** Send a notification only once per key (e.g. "habit:3:2026-12-14"). */
export async function sendOnce(key: string, payload: PushPayload, origin: string) {
  const inserted = await query(
    `INSERT INTO notification_log (key) VALUES ($1) ON CONFLICT (key) DO NOTHING RETURNING key`,
    [key]
  );
  if (!inserted.length) return false;
  const r = await sendToAll(payload, origin);
  if (r.total > 0 && r.sent === 0) {
    // Nothing delivered: forget it so the next cron run tries again.
    await query(`DELETE FROM notification_log WHERE key = $1`, [key]);
    return false;
  }
  return true;
}
