"use client";

import { useMemo, useState } from "react";
import { Check, Minus, Pencil, Plus } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { Sheet } from "@/components/Sheet";
import { Empty, ErrorBox, Ring, Skeleton } from "@/components/rows";
import { api, localDateOf, todayISO, useData, type Habit, type HabitLog } from "@/lib/client";
import { addDays, habitStats, isScheduled, weekday } from "@/lib/habit-stats";

type Data = { habits: Habit[]; logs: HabitLog[] };

export default function HabitsPage() {
  const { openHabit, toast } = useApp();
  const today = todayISO();
  const from = addDays(today, -120);
  const { data, error, reload, setData } = useData<Data>(`/api/habits?from=${from}&all=1`);
  const [day, setDay] = useState(today);
  const [detail, setDetail] = useState<Habit | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const counts = useMemo(() => {
    const m = new Map<number, Map<string, number>>();
    for (const l of data?.logs ?? []) {
      if (!m.has(l.habitId)) m.set(l.habitId, new Map());
      m.get(l.habitId)!.set(l.date, l.count);
    }
    return m;
  }, [data]);

  const startOf = (h: Habit) => {
    const created = localDateOf(h.createdAt);
    const first = [...(counts.get(h.id)?.keys() ?? [])].sort()[0];
    return first && first < created ? first : created;
  };

  const active = (data?.habits ?? []).filter((h) => !h.archived);
  const archived = (data?.habits ?? []).filter((h) => h.archived);
  const build = active.filter((h) => h.kind === "build");
  const quit = active.filter((h) => h.kind === "quit");
  const dueToday = build.filter((h) => isScheduled(h, day));
  const rest = build.filter((h) => !isScheduled(h, day));
  const countOf = (h: Habit, d = day) => counts.get(h.id)?.get(d) ?? 0;
  const doneCount = dueToday.filter((h) => countOf(h) >= h.target).length;

  async function setCount(h: Habit, count: number, date = day) {
    if (!data) return;
    const prev = data;
    const logs = data.logs.filter((l) => !(l.habitId === h.id && l.date === date));
    if (count > 0) logs.push({ habitId: h.id, date, count });
    setData({ ...data, logs }); // optimistic
    if (count >= h.target && h.kind === "build" && navigator.vibrate) navigator.vibrate([10, 40, 18]);
    try {
      await fetch(`/api/habits/${h.id}/log`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, count }),
      }).then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not save");
      });
    } catch (err) {
      setData(prev);
      toast((err as Error).message, "error");
    }
  }

  const strip = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const pct = dueToday.length ? doneCount / dueToday.length : 0;

  return (
    <>
      <header className="header">
        <div>
          <h1>Habits</h1>
          <div className="sub">
            {data
              ? dueToday.length
                ? `${doneCount} of ${dueToday.length} done ${day === today ? "today" : "that day"}`
                : "Small steps, every day"
              : "Loading…"}
          </div>
        </div>
        <button className="icon-btn" onClick={() => openHabit()} aria-label="New habit">
          <Plus size={20} />
        </button>
      </header>

      <div className="glass week-strip">
        {strip.map((d) => {
          const due = build.filter((h) => isScheduled(h, d));
          const all = due.length > 0 && due.every((h) => countOf(h, d) >= h.target);
          return (
            <button key={d} className={`wday ${d === day ? "on" : ""}`} onClick={() => setDay(d)}>
              <small>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday(d)]}</small>
              <strong>{Number(d.slice(8))}</strong>
              <i className={all ? "full" : due.some((h) => countOf(h, d) > 0) ? "part" : ""} />
            </button>
          );
        })}
      </div>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <div className="stack">
          <Skeleton h={110} />
          <Skeleton h={80} />
          <Skeleton h={80} />
        </div>
      ) : active.length === 0 ? (
        <div className="glass" style={{ marginTop: 12 }}>
          <Empty emoji="🌱" title="Start your first habit" hint="Build something good, or quit something that holds you back." />
          <div style={{ padding: "0 16px 18px" }}>
            <button className="btn primary block" onClick={() => openHabit()}>
              Create a habit
            </button>
          </div>
        </div>
      ) : (
        <>
          {dueToday.length > 0 && (
            <div className="glass hero row" style={{ marginTop: 12, gap: 16 }}>
              <Ring value={pct} size={72} stroke={7}>
                {Math.round(pct * 100)}%
              </Ring>
              <div className="grow">
                <div style={{ fontWeight: 720, fontSize: 17 }}>
                  {pct === 1 ? "Perfect day! 🎉" : pct >= 0.5 ? "Keep the momentum 💪" : doneCount ? "Nice start ✨" : "Let's begin 🌅"}
                </div>
                <div className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>
                  {dueToday.length - doneCount ? `${dueToday.length - doneCount} habit${dueToday.length - doneCount > 1 ? "s" : ""} left` : "Everything is checked off"}
                </div>
              </div>
            </div>
          )}

          {dueToday.length > 0 && <div className="section-title">Build</div>}
          <div className="stack">
            {dueToday.map((h) => {
              const c = countOf(h);
              const done = c >= h.target;
              const st = habitStats(h, counts.get(h.id) ?? new Map(), today, startOf(h));
              return (
                <div key={h.id} className={`glass habit ${done ? "done" : ""}`} style={{ ["--hc" as string]: h.color }}>
                  <button className="habit-main" onClick={() => setDetail(h)}>
                    <span className="emoji" style={{ background: `${h.color}26`, borderColor: `${h.color}44` }}>
                      {h.emoji}
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="title ellipsis" style={{ display: "block" }}>
                        {h.name}
                      </span>
                      <span className="meta">
                        {st.current > 0 ? `🔥 ${st.current} day${st.current > 1 ? "s" : ""}` : "No streak yet"}
                        {h.target > 1 ? ` · ${c}/${h.target}` : ""}
                        {h.remindTime ? ` · ⏰ ${h.remindTime}` : ""}
                      </span>
                      <Dots h={h} counts={counts.get(h.id)} end={day} />
                    </span>
                  </button>
                  {h.target > 1 && c > 0 && (
                    <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setCount(h, c - 1)} aria-label="Undo one">
                      <Minus size={16} />
                    </button>
                  )}
                  <button
                    className={`habit-check ${done ? "on" : ""}`}
                    onClick={() => setCount(h, done ? 0 : c + 1)}
                    aria-label={done ? `Undo ${h.name}` : `Check ${h.name}`}
                  >
                    {h.target > 1 && !done ? (
                      <Ring value={c / h.target} size={46} stroke={4} color={h.color}>
                        {c}
                      </Ring>
                    ) : (
                      <Check size={24} strokeWidth={3} />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {quit.length > 0 && <div className="section-title">Quitting</div>}
          <div className="stack">
            {quit.map((h) => {
              const slipped = countOf(h) > 0;
              const st = habitStats(h, counts.get(h.id) ?? new Map(), today, startOf(h));
              return (
                <div key={h.id} className="glass habit">
                  <button className="habit-main" onClick={() => setDetail(h)}>
                    <span className="emoji" style={{ background: `${h.color}26`, borderColor: `${h.color}44` }}>
                      {h.emoji}
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="title ellipsis" style={{ display: "block" }}>
                        {h.name}
                      </span>
                      <span className="meta">Best: {st.best} day{st.best === 1 ? "" : "s"} · {st.slips30} slip{st.slips30 === 1 ? "" : "s"} in 30 days</span>
                    </span>
                    <span className="center" style={{ marginRight: 6 }}>
                      <span style={{ display: "block", fontSize: 24, fontWeight: 800, color: slipped ? "var(--red)" : "var(--green)" }}>
                        {st.current}
                      </span>
                      <span className="faint" style={{ fontSize: 11 }}>
                        {st.current === 1 ? "day clean" : "days clean"}
                      </span>
                    </span>
                  </button>
                  <button
                    className={`chip ${slipped ? "on" : ""}`}
                    style={{ flex: "none", borderColor: slipped ? "rgba(251,113,133,.6)" : undefined, background: slipped ? "rgba(251,113,133,.2)" : undefined }}
                    onClick={() => setCount(h, slipped ? 0 : 1)}
                  >
                    {slipped ? "Slipped ↺" : "I slipped"}
                  </button>
                </div>
              );
            })}
          </div>

          {rest.length > 0 && (
            <>
              <div className="section-title">Rest day</div>
              <div className="glass list" style={{ opacity: 0.7 }}>
                {rest.map((h) => (
                  <button key={h.id} className="item" onClick={() => setDetail(h)}>
                    <span className="emoji">{h.emoji}</span>
                    <span className="grow title">{h.name}</span>
                    <span className="meta">Not scheduled</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {archived.length > 0 && (
        <>
          <div className="section-title">
            Archived <button onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Hide" : `Show (${archived.length})`}</button>
          </div>
          {showArchived && (
            <div className="glass list">
              {archived.map((h) => (
                <button key={h.id} className="item" onClick={() => openHabit(h)}>
                  <span className="emoji">{h.emoji}</span>
                  <span className="grow title">{h.name}</span>
                  <span className="meta">Tap to restore</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {detail && (
        <HabitDetail
          habit={detail}
          counts={counts.get(detail.id) ?? new Map()}
          start={startOf(detail)}
          onClose={() => setDetail(null)}
          onEdit={() => {
            const h = detail;
            setDetail(null);
            openHabit(h);
          }}
          onToggle={(d, c) => setCount(detail, c, d)}
        />
      )}
    </>
  );
}

function Dots({ h, counts, end }: { h: Habit; counts?: Map<string, number>; end: string }) {
  return (
    <span className="dots">
      {Array.from({ length: 7 }, (_, i) => addDays(end, i - 6)).map((d) => {
        const c = counts?.get(d) ?? 0;
        const sched = isScheduled(h, d);
        return (
          <i
            key={d}
            style={{
              background: c >= h.target ? h.color : c > 0 ? `${h.color}66` : "rgba(255,255,255,.1)",
              opacity: sched ? 1 : 0.35,
            }}
          />
        );
      })}
    </span>
  );
}

function HabitDetail({
  habit: h,
  counts,
  start,
  onClose,
  onEdit,
  onToggle,
}: {
  habit: Habit;
  counts: Map<string, number>;
  start: string;
  onClose: () => void;
  onEdit: () => void;
  onToggle: (date: string, count: number) => void;
}) {
  const today = todayISO();
  const st = habitStats(h, counts, today, start);
  // 12 weeks heatmap, columns = weeks ending this week
  const endOfWeek = addDays(today, 6 - weekday(today));
  const first = addDays(endOfWeek, -83);
  const cells = Array.from({ length: 84 }, (_, i) => addDays(first, i));

  const tiles =
    h.kind === "quit"
      ? [
          { k: "Days clean", v: st.current },
          { k: "Best run", v: st.best },
          { k: "Slips (30d)", v: st.slips30 },
        ]
      : [
          { k: "Streak", v: `🔥 ${st.current}` },
          { k: "Best", v: st.best },
          { k: "30-day", v: st.rate === null ? "—" : `${Math.round(st.rate * 100)}%` },
        ];

  return (
    <Sheet
      title={
        <span>
          {h.emoji} {h.name}
        </span>
      }
      onClose={onClose}
      actions={
        <button className="icon-btn" onClick={onEdit} aria-label="Edit habit">
          <Pencil size={17} />
        </button>
      }
    >
      <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        {tiles.map((t) => (
          <div key={t.k} className="stat center">
            <div className="k" style={{ justifyContent: "center" }}>
              {t.k}
            </div>
            <div className="v">{t.v}</div>
          </div>
        ))}
      </div>

      <div className="section-title" style={{ marginTop: 18 }}>
        Last 12 weeks <span className="faint" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500 }}>tap a day to change</span>
      </div>
      <div className="heatmap">
        {cells.map((d) => {
          const c = counts.get(d) ?? 0;
          const future = d > today;
          const before = d < start;
          const sched = isScheduled(h, d);
          const full = h.kind === "build" ? c >= h.target : c > 0;
          const color = h.kind === "quit" ? "#fb7185" : h.color;
          return (
            <button
              key={d}
              title={d}
              disabled={future}
              onClick={() => onToggle(d, h.kind === "quit" ? (c ? 0 : 1) : full ? 0 : h.target)}
              style={{
                background: future ? "transparent" : full ? color : c > 0 ? `${color}66` : before || !sched ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.08)",
                outline: d === today ? "2px solid rgba(255,255,255,.7)" : "none",
              }}
            />
          );
        })}
      </div>
      <div className="row faint" style={{ justifyContent: "space-between", fontSize: 11.5, marginTop: 6 }}>
        <span>12 weeks ago</span>
        <span>{h.kind === "quit" ? "red = slipped" : "filled = done"}</span>
        <span>this week</span>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>
        {h.kind === "quit"
          ? "Every clean day counts. If you slip, just mark it and keep going — the streak restarts, your progress doesn't vanish."
          : `${h.days.length ? `Scheduled ${h.days.length}× a week` : "Every day"} · ${h.target}× per day${h.remindTime ? ` · reminder at ${h.remindTime}` : ""}`}
      </p>
    </Sheet>
  );
}
