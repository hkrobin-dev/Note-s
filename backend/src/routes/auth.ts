import { Router } from "../lib/async-router";
import { body, validationResult } from "express-validator";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { getSecret, signToken } from "../middleware/auth";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().min(2).max(30).optional(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

/** Convert a JWT TTL like "15m" or "7d" into milliseconds for cookie maxAge. */
function ttlToMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!match) return 15 * 60_000;
  const units: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return Number(match[1]) * (units[match[2]] ?? 60_000);
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

/**
 * Issue a short-lived access token plus a longer-lived refresh token.
 * The browser never sees these (httpOnly), and the client refreshes the
 * access token automatically on a 401 so a work session never dies after
 * JWT_ACCESS_TTL minutes.
 */
function setAuthCookies(res: import("express").Response, userId: string, email: string) {
  const accessTtl = process.env.JWT_ACCESS_TTL || "15m";
  const refreshTtl = process.env.JWT_REFRESH_TTL || "7d";
  const token = signToken(userId, email, accessTtl);
  const refreshToken = signToken(userId, email, refreshTtl);
  res.cookie("token", token, { ...cookieOptions(), maxAge: ttlToMs(accessTtl) });
  res.cookie("refreshToken", refreshToken, { ...cookieOptions(), maxAge: ttlToMs(refreshTtl) });
  return token;
}

router.post(
  "/register",
  body("email").isEmail(),
  body("password").isLength({ min: 6 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const { email, username, password } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: { email, username, passwordHash },
      select: { id: true, email: true, username: true, createdAt: true },
    });

    // default settings
    await prisma.userSetting.create({ data: { userId: user.id } });

    const token = setAuthCookies(res, user.id, user.email);
    res.status(201).json({ user, token });
  },
);

router.post(
  "/login",
  body("email").isEmail(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const token = setAuthCookies(res, user.id, user.email);
    res.json({
      user: { id: user.id, email: user.email, username: user.username },
      token,
    });
  },
);

/**
 * The access token expires quickly. This endpoint exchanges the long-lived
 * refresh cookie for a new access cookie without asking the user to log in
 * again. A 401 from here means the session is really over.
 */
router.post("/refresh", (req, res) => {
  const token = req.cookies?.refreshToken || req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  try {
    const payload = jwt.verify(token, getSecret()) as { userId: string; email: string };
    const accessTtl = process.env.JWT_ACCESS_TTL || "15m";
    const accessToken = signToken(payload.userId, payload.email, accessTtl);
    res.cookie("token", accessToken, { ...cookieOptions(), maxAge: ttlToMs(accessTtl) });
    res.json({ ok: true, token: accessToken });
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie("token", { path: "/" });
  res.clearCookie("refreshToken", { path: "/" });
  res.json({ ok: true });
});

router.get("/me", async (req, res) => {
  const token = req.cookies?.token || req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  try {
    const payload = jwt.verify(token, getSecret()) as { userId: string };
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, username: true, theme: true, avatarUrl: true, createdAt: true },
    });
    if (!user) return res.status(401).json({ error: "User not found" });
    res.json({ user });
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
});

export default router;
