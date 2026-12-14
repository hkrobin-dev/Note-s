import { fail, handle, ok } from "@/lib/http";
import { sendToAll } from "@/lib/push";

export const POST = handle(async (req: Request) => {
  const r = await sendToAll(
    { title: "🔔 Notifications are on", body: "This is how reminders will look on your phone.", url: "/", tag: "test" },
    new URL(req.url).origin
  );
  if (r.sent) return ok({ sent: r.sent });
  if (!r.total) return fail("No phone is subscribed yet. Tap “Turn on notifications” first.", 400);
  return fail(`Couldn't deliver the notification: ${r.error || "unknown error"}`, 502);
});
