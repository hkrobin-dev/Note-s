"use client";

import { useState } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { Empty, ErrorBox, Skeleton, TaskRow } from "@/components/rows";
import { api, todayISO, useData, type Task } from "@/lib/client";

export default function TasksPage() {
  const { toast } = useApp();
  const { data, error, reload } = useData<Task[]>("/api/tasks");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"open" | "done">("open");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await api("/api/tasks", { method: "POST", body: { title: title.trim() } });
      setTitle("");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const today = todayISO();
  const open = data?.filter((t) => !t.done) ?? [];
  const done = data?.filter((t) => t.done) ?? [];
  const overdue = open.filter((t) => t.due && t.due < today);
  const dueToday = open.filter((t) => t.due === today);
  const later = open.filter((t) => !t.due || t.due > today);

  return (
    <>
      <header className="header">
        <div>
          <h1>Tasks</h1>
          <div className="sub">
            {data ? (open.length ? `${open.length} to do${dueToday.length ? ` · ${dueToday.length} today` : ""}` : "All clear ✨") : "Loading…"}
          </div>
        </div>
      </header>

      <form onSubmit={add} className="glass row" style={{ padding: 6, borderRadius: 20 }}>
        <input
          className="input grow"
          style={{ border: 0, background: "none" }}
          placeholder="Add a task and press enter…"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={300}
        />
        <button className="btn primary" style={{ width: 46, height: 46, padding: 0, borderRadius: 14 }} disabled={busy || !title.trim()} aria-label="Add task">
          {busy ? <Loader2 size={18} className="spin" /> : <ArrowUp size={20} />}
        </button>
      </form>

      <div className="seg" style={{ margin: "14px 0 4px" }}>
        <button className={tab === "open" ? "on" : ""} onClick={() => setTab("open")}>
          To do {open.length ? `(${open.length})` : ""}
        </button>
        <button className={tab === "done" ? "on" : ""} onClick={() => setTab("done")}>
          Done {done.length ? `(${done.length})` : ""}
        </button>
      </div>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <div className="stack" style={{ marginTop: 12 }}>
          <Skeleton h={60} />
          <Skeleton h={60} />
          <Skeleton h={60} />
        </div>
      ) : tab === "done" ? (
        <Group title="Completed (last 60 days)" tasks={done} empty={<Empty emoji="🏁" title="Nothing done yet" hint="Finished tasks show up here" />} />
      ) : open.length === 0 ? (
        <div className="glass" style={{ marginTop: 12 }}>
          <Empty emoji="🎉" title="You're all caught up" hint="Add something above when you need to" />
        </div>
      ) : (
        <>
          {overdue.length > 0 && <Group title="Overdue" tasks={overdue} />}
          {dueToday.length > 0 && <Group title="Today" tasks={dueToday} />}
          {later.length > 0 && <Group title={overdue.length || dueToday.length ? "Later" : "All tasks"} tasks={later} />}
        </>
      )}
    </>
  );
}

function Group({ title, tasks, empty }: { title: string; tasks: Task[]; empty?: React.ReactNode }) {
  return (
    <>
      <div className="section-title">{title}</div>
      <div className="glass list">{tasks.length ? tasks.map((t) => <TaskRow key={t.id} task={t} />) : empty}</div>
    </>
  );
}
