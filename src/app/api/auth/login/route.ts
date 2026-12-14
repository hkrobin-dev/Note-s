import { cookies } from "next/headers";
import { checkPassword, createSessionToken, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";
import { fail, handle, ok, readJson, str } from "@/lib/http";

export const POST = handle(async (req: Request) => {
  if (!process.env.APP_PASSWORD) {
    return fail("APP_PASSWORD is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.", 500);
  }
  const body = await readJson(req);
  // Slow down guessing a little.
  await new Promise((r) => setTimeout(r, 400));
  if (!(await checkPassword(str(body.password, 500)))) return fail("Wrong password", 401);

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return ok({ ok: true });
});
