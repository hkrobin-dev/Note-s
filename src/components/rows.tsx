"use client";

import { useState } from "react";
import { Check, Pin } from "lucide-react";
import { api, categoryOf, dayLabel, money, timeAgo, todayISO, type Note, type Task, type Tx } from "@/lib/client";
import { useApp } from "./AppShell";

export function TxRow({ tx }: { tx: Tx }) {
  const { openTx, currency } = useApp();
  const c = categoryOf(tx.type, tx.category);
  return (
    <button className="item" onClick={() => openTx({ tx })}>
      <span className="emoji" style={{ background: `${c.color}22`, borderColor: `${c.color}33` }}>
        {c.emoji}
      </span>
      <span className="grow">
        <span className="title ellipsis" style={{ display: "block" }}>
          {tx.note || c.name}
        </span>
        <span className="meta">{tx.note ? c.name : tx.type === "income" ? "Income" : "Expense"}</span>
      </span>
      <span className={`amount ${tx.type === "income" ? "green" : ""}`}>
        {money(tx.type === "income" ? tx.amount : -tx.amount, currency, { sign: true })}
      </span>
    </button>
  );
}

export function TaskRow({ task, showProject = true }: { task: Task; showProject?: boolean }) {
  const { openTask, toast } = useApp();
  const [done, setDone] = useState(task.done);
  const today = todayISO();
  const overdue = !done && task.due && task.due < today;

  async function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    const next = !done;
    setDone(next);
    if (next && navigator.vibrate) navigator.vibrate(12);
    try {
      await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { done: next } });
    } catch (err) {
      setDone(!next);
      toast((err as Error).message, "error");
    }
  }

  return (
    <div className={`item ${done ? "task-done" : ""}`} role="button" tabIndex={0} onClick={() => openTask(task)}>
      <button className={`check ${done ? "on" : ""}`} onClick={toggle} aria-label={done ? "Mark not done" : "Mark done"}>
        {done && <Check size={16} strokeWidth={3} />}
      </button>
      <span className="grow">
        <span className="title" style={{ display: "block", wordBreak: "break-word" }}>
          {task.priority === "high" && !done && <span title="High priority">🔥 </span>}
          {task.title}
        </span>
        {(showProject && task.projectName) || (task.status === "doing" && !done) ? (
          <span className="meta">
            {showProject && task.projectName ? `${task.projectEmoji ?? ""} ${task.projectName}` : ""}
            {showProject && task.projectName && task.status === "doing" && !done ? " · " : ""}
            {task.status === "doing" && !done ? "In progress" : ""}
          </span>
        ) : null}
      </span>
      {task.due && !done && (
        <span className={`pill ${overdue ? "red" : task.due === today ? "amber" : ""}`}>
          {overdue ? "Overdue · " : ""}
          {dayLabel(task.due)}
        </span>
      )}
    </div>
  );
}

export function NoteCard({ note }: { note: Note }) {
  const { openNote } = useApp();
  return (
    <button className="note-card glass tap" onClick={() => openNote(note)}>
      {note.title && <h3>{note.title}</h3>}
      {note.body && <p>{note.body}</p>}
      {!note.title && !note.body && <p className="faint">Empty note</p>}
      <div className="foot">
        <span>{timeAgo(note.updatedAt)}</span>
        <span className="row" style={{ gap: 6 }}>
          {note.pinned && <Pin size={12} />}
          {note.mood && <span style={{ fontSize: 15 }}>{note.mood}</span>}
        </span>
      </div>
    </button>
  );
}

export function Empty({ emoji, title, hint }: { emoji: string; title: string; hint?: string }) {
  return (
    <div className="empty">
      <div className="big-emoji">{emoji}</div>
      <div style={{ fontWeight: 650, color: "var(--text)" }}>{title}</div>
      {hint && <div style={{ fontSize: 13.5, marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

export function Skeleton({ h = 80 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h }} />;
}

export function ErrorBox({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="glass card center">
      <div style={{ fontSize: 30 }}>⚠️</div>
      <p className="muted" style={{ margin: "6px 0 14px", wordBreak: "break-word" }}>
        {message}
      </p>
      <button className="btn" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function Ring({ value, size = 46, stroke = 5, color = "url(#ringGrad)", children }: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <span style={{ position: "relative", width: size, height: size, display: "inline-grid", placeItems: "center", flex: "none" }}>
      <svg width={size} height={size} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.1)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <span style={{ position: "relative", fontSize: size > 60 ? 15 : 11.5, fontWeight: 750 }}>{children}</span>
    </span>
  );
}
