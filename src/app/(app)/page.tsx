"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Check, Settings as SettingsIcon, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { Empty, ErrorBox, NoteCard, Ring, Skeleton, TaskRow } from "@/components/rows";
import { isScheduled } from "@/lib/habit-stats";
import {
  categoryOf,
  greeting,
  money,
  monthLabel,
  thisMonth,
  todayISO,
  useData,
  type Habit,
  type HabitLog,
  type Note,
  type Project,
  type Settings,
  type Task,
} from "@/lib/client";

type Summary = {
  income: number;
  expense: number;
  todaySpent: number;
  byCategory: { category: string; total: number }[];
  notes: Note[];
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  projects: Project[];
  settings: Settings;
};

export default function HomePage() {
  const { currency, setCurrency, openTx, openNote, openTask } = useApp();
  const month = thisMonth();
  const { data, error, reload } = useData<Summary>(`/api/summary?month=${month}&today=${todayISO()}`);

  useEffect(() => {
    if (data && data.settings.currency !== currency) setCurrency(data.settings.currency);
  }, [data, currency, setCurrency]);

  // Keep the server's timezone in sync with the phone (used for timed reminders).
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (data && tz && data.settings.timezone !== tz) {
      fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ timezone: tz }) });
    }
  }, [data]);

  const name = data?.settings.name;
  const now = new Date();

  return (
    <>
      <header className="header">
        <div>
          <h1>
            {greeting()}
            {name ? `, ${name}` : ""} 👋
          </h1>
          <div className="sub">{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</div>
        </div>
        <Link href="/settings" className="icon-btn" aria-label="Settings">
          <SettingsIcon size={19} />
        </Link>
      </header>

      <AskBar />

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <div className="stack">
          <Skeleton h={200} />
          <Skeleton h={90} />
          <Skeleton h={160} />
        </div>
      ) : (
        <Content data={data} currency={currency} month={month} openTx={openTx} openNote={openNote} openTask={openTask} />
      )}
    </>
  );
}

function Content({
  data,
  currency,
  month,
  openTx,
  openNote,
  openTask,
}: {
  data: Summary;
  currency: string;
  month: string;
  openTx: ReturnType<typeof useApp>["openTx"];
  openNote: ReturnType<typeof useApp>["openNote"];
  openTask: ReturnType<typeof useApp>["openTask"];
}) {
  const balance = data.income - data.expense;
  const budget = Number(data.settings.monthlyBudget) || 0;
  const used = budget ? data.expense / budget : 0;
  const top = data.byCategory.slice(0, 4);
  const maxCat = top[0]?.total || 1;

  // days left in month for a daily allowance
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const perDay = budget > data.expense ? (budget - data.expense) / daysLeft : 0;

  return (
    <>
      <section className="glass hero">
        <div className="label">Balance · {monthLabel(month)}</div>
        <div className={`big ${balance < 0 ? "red" : ""}`}>{money(balance, currency)}</div>
        <div className="row">
          <button className="stat tap" style={{ textAlign: "left" }} onClick={() => openTx({ type: "income" })}>
            <div className="k">
              <ArrowUpRight size={14} className="green" /> Income
            </div>
            <div className="v">{money(data.income, currency)}</div>
          </button>
          <button className="stat tap" style={{ textAlign: "left" }} onClick={() => openTx({ type: "expense" })}>
            <div className="k">
              <ArrowDownRight size={14} className="red" /> Spent
            </div>
            <div className="v">{money(data.expense, currency)}</div>
          </button>
        </div>
        {budget > 0 && (
          <div style={{ marginTop: 16 }}>
            <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5, marginBottom: 7 }}>
              <span className="muted">Budget {money(budget, currency)}</span>
              <span style={{ fontWeight: 650 }} className={used > 1 ? "red" : ""}>
                {used > 1 ? `${money(data.expense - budget, currency)} over` : `${money(budget - data.expense, currency)} left`}
              </span>
            </div>
            <div className={`progress ${used > 0.85 ? "warn" : ""}`}>
              <i style={{ width: `${Math.min(100, used * 100)}%` }} />
            </div>
          </div>
        )}
      </section>

      <div className="grid2" style={{ marginTop: 10 }}>
        <div className="glass card">
          <div className="muted" style={{ fontSize: 12.5 }}>
            Spent today
          </div>
          <div style={{ fontSize: 21, fontWeight: 750, marginTop: 2 }}>{money(data.todaySpent, currency)}</div>
        </div>
        <div className="glass card">
          <div className="muted" style={{ fontSize: 12.5 }}>
            {budget > 0 ? "Can spend / day" : "Saved this month"}
          </div>
          <div style={{ fontSize: 21, fontWeight: 750, marginTop: 2 }} className={budget > 0 ? "" : balance >= 0 ? "green" : "red"}>
            {budget > 0
              ? money(Math.floor(perDay), currency)
              : data.income > 0
                ? `${Math.round((balance / data.income) * 100)}%`
                : "—"}
          </div>
        </div>
      </div>

      <HabitsToday key={JSON.stringify(data.habitLogs)} habits={data.habits} logs={data.habitLogs} />

      <div className="section-title">
        Where money went <Link href="/money">See all</Link>
      </div>
      <div className="glass card">
        {top.length === 0 ? (
          <Empty emoji="🪙" title="No spending yet this month" hint="Tap + to add your first expense" />
        ) : (
          top.map((c) => {
            const cat = categoryOf("expense", c.category);
            return (
              <div className="cat-row" key={c.category}>
                <span style={{ fontSize: 20 }}>{cat.emoji}</span>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{c.category}</div>
                  <div className="bar">
                    <i style={{ width: `${(c.total / maxCat) * 100}%`, background: cat.color }} />
                  </div>
                </div>
                <span className="amount" style={{ fontSize: 14 }}>
                  {money(c.total, currency)}
                </span>
              </div>
            );
          })
        )}
      </div>

      <div className="section-title">
        To do <button onClick={() => openTask()}>+ Add</button>
      </div>
      <div className="glass list">
        {data.tasks.length === 0 ? (
          <Empty emoji="🌿" title="Nothing to do" hint="Enjoy your day" />
        ) : (
          data.tasks.map((t) => <TaskRow key={t.id} task={t} />)
        )}
      </div>

      {data.projects.length > 0 && (
        <>
          <div className="section-title">
            Projects <Link href="/projects">All</Link>
          </div>
          <div className="stack">
            {data.projects.map((p) => {
              const pct = p.taskCount ? (p.doneCount ?? 0) / p.taskCount : 0;
              return (
                <Link key={p.id} href={`/projects/${p.id}`} className="glass card tap row" style={{ padding: 12 }}>
                  <span className="emoji" style={{ background: `${p.color}2a` }}>
                    {p.emoji}
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="title ellipsis" style={{ display: "block", fontWeight: 650 }}>
                      {p.name}
                    </span>
                    <span className="meta muted" style={{ fontSize: 12.5 }}>
                      {p.doneCount}/{p.taskCount} tasks
                    </span>
                  </span>
                  <Ring value={pct} size={40} stroke={4} color={p.color}>
                    {Math.round(pct * 100)}
                  </Ring>
                </Link>
              );
            })}
          </div>
        </>
      )}

      <div className="section-title">
        Recent notes <Link href="/notes">All notes</Link>
      </div>
      {data.notes.length === 0 ? (
        <button className="glass card tap" style={{ width: "100%" }} onClick={() => openNote()}>
          <Empty emoji="📝" title="Write today's first note" hint="Tap to start writing" />
        </button>
      ) : (
        <div className="notes-grid">
          {data.notes.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </div>
      )}
    </>
  );
}

function AskBar() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      className="glass ask-home"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/ask?q=${encodeURIComponent(q.trim())}` : "/ask");
      }}
    >
      <Sparkles size={18} color="#facc15" />
      <input placeholder="Ask anything about your life…" value={q} onChange={(e) => setQ(e.target.value)} />
    </form>
  );
}

function HabitsToday({ habits, logs }: { habits: Habit[]; logs: HabitLog[] }) {
  const { toast } = useApp();
  const today = todayISO();
  const [counts, setCounts] = useState(() => new Map(logs.map((l) => [l.habitId, l.count])));
  const due = habits.filter((h) => h.kind === "build" && isScheduled(h, today));
  if (!due.length) return null;
  const done = due.filter((h) => (counts.get(h.id) ?? 0) >= h.target).length;

  async function tap(h: Habit) {
    const c = counts.get(h.id) ?? 0;
    const next = c >= h.target ? 0 : c + 1;
    setCounts(new Map(counts).set(h.id, next));
    if (next >= h.target && navigator.vibrate) navigator.vibrate([10, 40, 18]);
    const res = await fetch(`/api/habits/${h.id}/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: today, count: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setCounts(new Map(counts));
      toast("Could not save habit", "error");
    }
  }

  return (
    <>
      <div className="section-title">
        Habits today · {done}/{due.length} <Link href="/habits">Open</Link>
      </div>
      <div className="habit-strip">
        {due.map((h) => {
          const c = counts.get(h.id) ?? 0;
          const ok = c >= h.target;
          return (
            <button key={h.id} className={`glass habit-pill ${ok ? "on" : ""}`} style={{ ["--hc" as string]: h.color }} onClick={() => tap(h)}>
              <span className="hp-emoji">{ok ? <Check size={18} strokeWidth={3} /> : h.emoji}</span>
              <span className="ellipsis" style={{ maxWidth: 96 }}>
                {h.name}
              </span>
              {h.target > 1 && (
                <small className="faint">
                  {c}/{h.target}
                </small>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
