"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  FileText,
  Flame,
  FolderKanban,
  Home,
  LayoutGrid,
  NotebookPen,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { api, type Habit, type Note, type PageMeta, type Project, type Task, type TxType } from "@/lib/client";
import type { Tx } from "@/lib/client";
import { Sheet } from "./Sheet";
import { TxSheet } from "./TxSheet";
import { NoteSheet } from "./NoteSheet";
import { TaskSheet } from "./TaskSheet";
import { HabitSheet } from "./HabitSheet";
import { ProjectSheet } from "./ProjectSheet";

type Open =
  | { kind: "menu" }
  | { kind: "tx"; tx?: Tx; type?: TxType }
  | { kind: "note"; note?: Note }
  | { kind: "task"; task?: Task; projectId?: number; status?: Task["status"] }
  | { kind: "habit"; habit?: Habit }
  | { kind: "project"; project?: Project }
  | null;

type Ctx = {
  openTx: (opts?: { tx?: Tx; type?: TxType }) => void;
  openNote: (note?: Note) => void;
  openTask: (task?: Task, opts?: { projectId?: number; status?: Task["status"] }) => void;
  openHabit: (habit?: Habit) => void;
  openProject: (project?: Project) => void;
  newPage: (parentId?: number | null, template?: { title: string; icon: string; blocks: unknown[] }) => Promise<void>;
  toast: (msg: string, kind?: "ok" | "error") => void;
  currency: string;
  setCurrency: (c: string) => void;
};

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppShell");
  return c;
};

const TABS = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/habits", label: "Habits", icon: Flame, match: (p: string) => p.startsWith("/habits") },
  null,
  { href: "/money", label: "Money", icon: Wallet, match: (p: string) => p.startsWith("/money") },
  {
    href: "/space",
    label: "Space",
    icon: LayoutGrid,
    match: (p: string) => /^\/(space|notes|pages|projects|tasks|ask|settings)/.test(p),
  },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [toastMsg, setToastMsg] = useState<{ msg: string; kind: "ok" | "error"; id: number } | null>(null);
  const [currency, setCurrencyState] = useState("৳");

  useEffect(() => {
    const saved = localStorage.getItem("mdn:currency");
    if (saved) setCurrencyState(saved);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  const setCurrency = useCallback((c: string) => {
    setCurrencyState(c);
    localStorage.setItem("mdn:currency", c);
  }, []);

  const toast = useCallback((msg: string, kind: "ok" | "error" = "ok") => {
    const id = Date.now();
    setToastMsg({ msg, kind, id });
    setTimeout(() => setToastMsg((t) => (t?.id === id ? null : t)), 2600);
  }, []);

  const newPage = useCallback<Ctx["newPage"]>(
    async (parentId, template) => {
      try {
        const page = await api<PageMeta>("/api/pages", {
          method: "POST",
          body: { parentId: parentId ?? null, title: template?.title ?? "", icon: template?.icon ?? "📄", blocks: template?.blocks ?? [] },
        });
        setOpen(null);
        router.push(`/pages/${page.id}`);
      } catch (err) {
        toast((err as Error).message, "error");
      }
    },
    [router, toast]
  );

  const close = useCallback(() => setOpen(null), []);
  const ctx: Ctx = {
    openTx: (o) => setOpen({ kind: "tx", ...o }),
    openNote: (note) => setOpen({ kind: "note", note }),
    openTask: (task, o) => setOpen({ kind: "task", task, ...o }),
    openHabit: (habit) => setOpen({ kind: "habit", habit }),
    openProject: (project) => setOpen({ kind: "project", project }),
    newPage,
    toast,
    currency,
    setCurrency,
  };

  const quick = [
    { label: "Expense", hint: "Money spent", icon: TrendingDown, color: "rgba(251,113,133,.22)", go: () => setOpen({ kind: "tx", type: "expense" }) },
    { label: "Income", hint: "Money received", icon: TrendingUp, color: "rgba(52,211,153,.22)", go: () => setOpen({ kind: "tx", type: "income" }) },
    { label: "Note", hint: "Thoughts, diary", icon: NotebookPen, color: "rgba(167,139,250,.25)", go: () => setOpen({ kind: "note" }) },
    { label: "Task", hint: "Something to do", icon: CheckSquare, color: "rgba(34,211,238,.22)", go: () => setOpen({ kind: "task" }) },
    { label: "Habit", hint: "Build or quit", icon: Flame, color: "rgba(251,146,60,.24)", go: () => setOpen({ kind: "habit" }) },
    { label: "Page", hint: "Notion-style doc", icon: FileText, color: "rgba(96,165,250,.22)", go: () => newPage(null) },
    { label: "Project", hint: "Plan & board", icon: FolderKanban, color: "rgba(244,114,182,.22)", go: () => setOpen({ kind: "project" }) },
    {
      label: "Ask AI",
      hint: "About your life",
      icon: Sparkles,
      color: "rgba(250,204,21,.2)",
      go: () => {
        setOpen(null);
        router.push("/ask");
      },
    },
  ];

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <div className="page" key={pathname}>
          {children}
        </div>
      </div>

      <nav className="nav glass" aria-label="Main">
        {TABS.map((t, i) =>
          t ? (
            <Link key={t.href} href={t.href} className={t.match(pathname) ? "on" : ""}>
              <t.icon size={22} strokeWidth={t.match(pathname) ? 2.3 : 1.9} />
              {t.label}
            </Link>
          ) : (
            <button
              key={i}
              className={`fab ${open?.kind === "menu" ? "open" : ""}`}
              aria-label="Add"
              onClick={() => setOpen(open?.kind === "menu" ? null : { kind: "menu" })}
            >
              <Plus size={28} strokeWidth={2.4} />
            </button>
          )
        )}
      </nav>

      {open?.kind === "menu" && (
        <Sheet title="Add something" onClose={close}>
          <div className="quick-grid">
            {quick.map((q) => (
              <button key={q.label} className="quick tap" onClick={q.go}>
                <span className="ic" style={{ background: q.color }}>
                  <q.icon size={20} />
                </span>
                <span>
                  {q.label}
                  <small>{q.hint}</small>
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {open?.kind === "tx" && <TxSheet tx={open.tx} type={open.type} onClose={close} />}
      {open?.kind === "note" && <NoteSheet note={open.note} onClose={close} />}
      {open?.kind === "task" && <TaskSheet task={open.task} projectId={open.projectId} status={open.status} onClose={close} />}
      {open?.kind === "habit" && <HabitSheet habit={open.habit} onClose={close} />}
      {open?.kind === "project" && <ProjectSheet project={open.project} onClose={close} />}

      {toastMsg && (
        <div key={toastMsg.id} className={`toast glass ${toastMsg.kind === "error" ? "error" : ""}`} role="status">
          {toastMsg.msg}
        </div>
      )}
    </AppCtx.Provider>
  );
}
