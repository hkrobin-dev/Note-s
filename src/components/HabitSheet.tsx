"use client";

import { useState } from "react";
import { Archive, Bell, BellOff, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { api, COLORS, WEEKDAYS, type Habit } from "@/lib/client";
import { Sheet } from "./Sheet";
import { useApp } from "./AppShell";
import { useConfirm } from "./useConfirm";

const BUILD_EMOJI = ["📚", "🏃", "💧", "🧘", "💪", "🥗", "😴", "🙏", "✍️", "🎸", "🧠", "🚶", "🦷", "💊", "🌅", "📵"];
const QUIT_EMOJI = ["🚭", "🍺", "🍔", "📱", "🎮", "🍬", "☕", "💸", "😡", "🛌"];
const IDEAS: { name: string; emoji: string; kind: "build" | "quit"; target?: number }[] = [
  { name: "Read 20 minutes", emoji: "📚", kind: "build" },
  { name: "Drink 8 glasses of water", emoji: "💧", kind: "build", target: 8 },
  { name: "Walk 30 minutes", emoji: "🚶", kind: "build" },
  { name: "Pray / meditate", emoji: "🙏", kind: "build" },
  { name: "Sleep before 12", emoji: "😴", kind: "build" },
  { name: "No smoking", emoji: "🚭", kind: "quit" },
  { name: "No junk food", emoji: "🍔", kind: "quit" },
  { name: "Less phone scrolling", emoji: "📱", kind: "quit" },
];

export function HabitSheet({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const { toast } = useApp();
  const [name, setName] = useState(habit?.name ?? "");
  const [emoji, setEmoji] = useState(habit?.emoji ?? "📚");
  const [color, setColor] = useState(habit?.color ?? COLORS[0]);
  const [kind, setKind] = useState<"build" | "quit">(habit?.kind ?? "build");
  const [days, setDays] = useState<number[]>(habit?.days ?? []);
  const [target, setTarget] = useState(habit?.target ?? 1);
  const [remind, setRemind] = useState<string | null>(habit?.remindTime ?? null);
  const [busy, setBusy] = useState(false);
  const del = useConfirm();

  const toggleDay = (d: number) => {
    const base = days.length === 0 ? [0, 1, 2, 3, 4, 5, 6] : days;
    const next = base.includes(d) ? base.filter((x) => x !== d) : [...base, d].sort();
    setDays(next.length === 7 ? [] : next.length === 0 ? base : next);
  };

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!name.trim()) return toast("Give the habit a name", "error");
    setBusy(true);
    try {
      const body = { name: name.trim(), emoji, color, kind, days, target: kind === "quit" ? 1 : target, remindTime: remind };
      if (habit) await api(`/api/habits/${habit.id}`, { method: "PATCH", body });
      else await api(`/api/habits`, { method: "POST", body });
      toast(habit ? "Habit updated" : kind === "quit" ? "You've got this 💪" : "Habit created 🔥");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function archive() {
    if (!habit) return;
    setBusy(true);
    try {
      await api(`/api/habits/${habit.id}`, { method: "PATCH", body: { archived: !habit.archived } });
      toast(habit.archived ? "Habit restored" : "Habit archived");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function remove() {
    if (!habit || !del.tap()) return;
    setBusy(true);
    try {
      await api(`/api/habits/${habit.id}`, { method: "DELETE" });
      toast("Habit deleted");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  const emojis = kind === "quit" ? QUIT_EMOJI : BUILD_EMOJI;

  return (
    <Sheet title={habit ? "Edit habit" : "New habit"} onClose={onClose}>
      <form onSubmit={save}>
        <div className="seg">
          <button type="button" className={kind === "build" ? "on inc" : ""} onClick={() => setKind("build")}>
            ✨ Build a habit
          </button>
          <button type="button" className={kind === "quit" ? "on exp" : ""} onClick={() => setKind("quit")}>
            🛑 Quit a habit
          </button>
        </div>

        {!habit && (
          <div className="chips" style={{ flexWrap: "nowrap", overflowX: "auto", margin: "12px -2px 0", paddingBottom: 4 }}>
            {IDEAS.filter((i) => i.kind === kind).map((i) => (
              <button
                type="button"
                key={i.name}
                className="chip"
                style={{ flex: "none" }}
                onClick={() => {
                  setName(i.name);
                  setEmoji(i.emoji);
                  setTarget(i.target ?? 1);
                }}
              >
                {i.emoji} {i.name}
              </button>
            ))}
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <span className="emoji" style={{ width: 52, height: 52, fontSize: 26, background: `${color}30`, borderColor: `${color}55` }}>
            {emoji}
          </span>
          <input
            className="input grow"
            placeholder={kind === "quit" ? "What do you want to stop?" : "What do you want to do?"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoFocus={!habit}
          />
        </div>

        <label className="field-label">Icon</label>
        <div className="chips">
          {emojis.map((e) => (
            <button type="button" key={e} className={`chip ${emoji === e ? "on" : ""}`} style={{ fontSize: 19, padding: "0 9px" }} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>

        <label className="field-label">Color</label>
        <div className="row" style={{ gap: 10 }}>
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              style={{
                width: 32,
                height: 32,
                borderRadius: 99,
                background: c,
                border: color === c ? "3px solid white" : "3px solid transparent",
                boxShadow: color === c ? `0 0 14px ${c}` : "none",
              }}
            />
          ))}
        </div>

        <label className="field-label">{kind === "quit" ? "Track on" : "Repeat on"}</label>
        <div className="row" style={{ gap: 6 }}>
          {WEEKDAYS.map((d, i) => {
            const on = days.length === 0 || days.includes(i);
            return (
              <button
                type="button"
                key={i}
                className={`chip ${on ? "on" : ""}`}
                style={{ flex: 1, justifyContent: "center", padding: 0 }}
                onClick={() => toggleDay(i)}
              >
                {d}
              </button>
            );
          })}
        </div>
        <div className="faint" style={{ fontSize: 12, margin: "6px 4px 0" }}>
          {days.length === 0 ? "Every day" : `${days.length} day${days.length > 1 ? "s" : ""} a week`}
        </div>

        {kind === "build" && (
          <>
            <label className="field-label">Times per day</label>
            <div className="row">
              <button type="button" className="icon-btn" onClick={() => setTarget(Math.max(1, target - 1))} aria-label="Less">
                <Minus size={18} />
              </button>
              <div className="grow center" style={{ fontSize: 22, fontWeight: 750 }}>
                {target}×
              </div>
              <button type="button" className="icon-btn" onClick={() => setTarget(Math.min(50, target + 1))} aria-label="More">
                <Plus size={18} />
              </button>
            </div>

            <label className="field-label">Reminder</label>
            <div className="row">
              <button
                type="button"
                className={`icon-btn ${remind ? "on" : ""}`}
                onClick={() => setRemind(remind ? null : "08:00")}
                aria-label={remind ? "Turn reminder off" : "Turn reminder on"}
              >
                {remind ? <Bell size={18} /> : <BellOff size={18} />}
              </button>
              {remind ? (
                <input className="input grow" type="time" value={remind} onChange={(e) => setRemind(e.target.value || null)} />
              ) : (
                <span className="muted grow">No reminder · tap the bell</span>
              )}
            </div>
          </>
        )}

        <div className="row" style={{ marginTop: 20 }}>
          {habit && (
            <>
              <button type="button" className="btn danger" onClick={remove} disabled={busy} aria-label="Delete habit">
                <Trash2 size={18} />
                {del.armed ? "Sure?" : ""}
              </button>
              <button type="button" className="btn" onClick={archive} disabled={busy} aria-label={habit.archived ? "Restore" : "Archive"}>
                <Archive size={18} />
              </button>
            </>
          )}
          <button className="btn primary grow" disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" /> : habit ? "Save" : "Create habit"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
