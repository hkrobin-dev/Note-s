/**
 * Single-user auth: one password (APP_PASSWORD). After login the browser keeps
 * a signed cookie "mdn_session" = "<expiresAtMs>.<hmac>". Uses Web Crypto so it
 * works both in proxy.ts and in route handlers.
 */
export const SESSION_COOKIE = "mdn_session";
export const SESSION_DAYS = 90;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function secretKey() {
  const secret = process.env.AUTH_SECRET || `mdn:${process.env.APP_PASSWORD ?? ""}`;
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
}

async function sign(value: string) {
  return toHex(await crypto.subtle.sign("HMAC", await secretKey(), enc.encode(value)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken() {
  const expires = String(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  return `${expires}.${await sign(expires)}`;
}

export async function verifySessionToken(token: string | undefined) {
  if (!token || !process.env.APP_PASSWORD) return false;
  const [expires, mac] = token.split(".");
  if (!expires || !mac || Number(expires) < Date.now()) return false;
  return safeEqual(mac, await sign(expires));
}

export async function checkPassword(input: string) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  // Compare hashes so length differences don't leak through timing.
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(input)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  return safeEqual(toHex(a), toHex(b));
}
