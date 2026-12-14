"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { daysBetween } from "./habit-stats";

/* ---------- types ---------- */
export type Note = {
  id: number;
  title: string;
  body: string;
  mood: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};
export type TxType = "expense" | "income";
export type Tx = { id: number; type: TxType; amount: number; category: string; note: string; date: string };
export type TaskStatus = "todo" | "doing" | "done";
export type Priority = "low" | "normal" | "high";
export type Task = {
  id: number;
  title: string;
  done: boolean;
  due: string | null;
  createdAt: string;
  projectId: number | null;
  projectName?: string | null;
  projectEmoji?: string | null;
  status: TaskStatus;
  priority: Priority;
  notes: string;
};
export type Habit = {
  id: number;
  name: string;
  emoji: string;
  color: string;
  kind: "build" | "quit";
  days: number[];
  target: number;
  remindTime: string | null;
  archived: boolean;
  createdAt: string;
};
export type HabitLog = { habitId: number; date: string; count: number };
export type ProjectStatus = "planning" | "active" | "paused" | "done";
export type Project = {
  id: number;
  name: string;
  emoji: string;
  color: string;
  description: string;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  pageId: number | null;
  createdAt: string;
  taskCount?: number;
  doneCount?: number;
  doingCount?: number;
};
export type BlockType = "p" | "h1" | "h2" | "h3" | "todo" | "bullet" | "number" | "quote" | "callout" | "code" | "divider";
export type Block = { id: string; type: BlockType; text: string; checked?: boolean };
export type PageMeta = { id: number; parentId: number | null; title: string; icon: string; updatedAt: string };
export type Page = PageMeta & {
  blocks: Block[];
  createdAt: string;
  children: PageMeta[];
  trail: { id: number; title: string; icon: string }[];
};
export type Settings = {
  name: string;
  currency: string;
  monthlyBudget: string;
  timezone: string;
  notifyHabits: string;
  notifyTasks: string;
  morningTime: string;
  notifySummary: string;
  summaryTime: string;
  notifyBudget: string;
};

/* ---------- api ---------- */
export const CHANGED_EVENT = "mdn:changed";

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 401 && typeof window !== "undefined" && location.pathname !== "/login") {
    location.href = "/login";
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  if (init?.method && init.method !== "GET" && typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }
  return data as T;
}

/** Fetch JSON and refetch automatically after any change made anywhere in the app. */
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(path);
  latest.current = path;

  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      if (latest.current === path) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (latest.current === path) setError((e as Error).message);
    } finally {
      if (latest.current === path) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    setLoading(true);
    setData(null);
    load();
    const onChange = () => load();
    window.addEventListener(CHANGED_EVENT, onChange);
    window.addEventListener("focus", onChange);
    return () => {
      window.removeEventListener(CHANGED_EVENT, onChange);
      window.removeEventListener("focus", onChange);
    };
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

/* ---------- dates (always the phone's local date) ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISODate(new Date());
export const thisMonth = () => todayISO().slice(0, 7);

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function dayLabel(iso: string) {
  const today = todayISO();
  const y = toISODate(new Date(Date.now() - 864e5));
  const t = toISODate(new Date(Date.now() + 864e5));
  if (iso === today) return "Today";
  if (iso === y) return "Yesterday";
  if (iso === t) return "Tomorrow";
  const [yy, mm, dd] = iso.split("-").map(Number);
  const d = new Date(yy, mm - 1, dd);
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(yy !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}

export function timeAgo(ts: string) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/* ---------- money ---------- */
export function money(n: number, currency = "৳", opts: { sign?: boolean } = {}) {
  const abs = Math.abs(n);
  const str = abs.toLocaleString(undefined, {
    minimumFractionDigits: abs % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return `${sign}${currency}${str}`;
}

/* ---------- categories ---------- */
export type Category = { name: string; emoji: string; color: string };

export const EXPENSE_CATEGORIES: Category[] = [
  { name: "Food", emoji: "🍜", color: "#fb923c" },
  { name: "Transport", emoji: "🚕", color: "#38bdf8" },
  { name: "Shopping", emoji: "🛍️", color: "#f472b6" },
  { name: "Bills", emoji: "💡", color: "#facc15" },
  { name: "Rent", emoji: "🏠", color: "#a78bfa" },
  { name: "Health", emoji: "💊", color: "#34d399" },
  { name: "Family", emoji: "👨‍👩‍👧", color: "#f87171" },
  { name: "Education", emoji: "📚", color: "#60a5fa" },
  { name: "Fun", emoji: "🎮", color: "#c084fc" },
  { name: "Mobile", emoji: "📱", color: "#2dd4bf" },
  { name: "Gift", emoji: "🎁", color: "#fda4af" },
  { name: "Other", emoji: "🧾", color: "#94a3b8" },
];

export const INCOME_CATEGORIES: Category[] = [
  { name: "Salary", emoji: "💼", color: "#34d399" },
  { name: "Business", emoji: "🏪", color: "#22d3ee" },
  { name: "Freelance", emoji: "💻", color: "#818cf8" },
  { name: "Gift", emoji: "🎁", color: "#f9a8d4" },
  { name: "Refund", emoji: "↩️", color: "#fcd34d" },
  { name: "Other", emoji: "💰", color: "#94a3b8" },
];

export function categoryOf(type: TxType, name: string): Category {
  const list = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return list.find((c) => c.name === name) ?? { name, emoji: type === "income" ? "💰" : "🧾", color: "#94a3b8" };
}

export const MOODS = ["😄", "🙂", "😐", "😔", "😤", "🥱", "🤩", "🙏"];

export const COLORS = ["#a78bfa", "#f472b6", "#fb923c", "#facc15", "#34d399", "#22d3ee", "#60a5fa", "#f87171"];
export const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
export const uid = () => Math.random().toString(36).slice(2, 10);

/** Local calendar date of a timestamp (phone's timezone). */
export const localDateOf = (ts: string) => toISODate(new Date(ts));

export function dueLabel(due: string | null) {
  if (!due) return null;
  const d = daysBetween(todayISO(), due);
  if (d < 0) return { text: `${-d} day${d === -1 ? "" : "s"} overdue`, cls: "red" };
  if (d === 0) return { text: "Due today", cls: "amber" };
  if (d <= 7) return { text: `${d} day${d === 1 ? "" : "s"} left`, cls: "amber" };
  return { text: `${d} days left`, cls: "" };
}

