"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileText, Pencil, Plus } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { STATUS_INFO } from "@/components/ProjectSheet";
import { Empty, ErrorBox, Ring, Skeleton, TaskRow } from "@/components/rows";
import { api, dayLabel, dueLabel, todayISO, useData, type PageMeta, type Project, type Task, type TaskStatus } from "@/lib/client";
import { addDays } from "@/lib/habit-stats";
import { TEMPLATES } from "@/lib/templates";

type Detail = Project & { tasks: Task[] };
const COLUMNS: { status: TaskStatus; label: string; color: string }[] = [
  { status: "todo", label: "To do", color: "#94a3b8" },
  { status: "doing", label: "Doing", color: "#fbbf24" },
  { status: "done", label: "Done", color: "#34d399" },
];

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { openProject, openTask, toast } = useApp();
  const { data, error, reload, setData } = useData<Detail>(`/api/projects/${id}`);
  const [view, setView] = useState<"board" | "timeline">("board");
  const [creatingPlan, setCreatingPlan] = useState(false);

  async function moveTask(t: Task, status: TaskStatus) {
    if (!data) return;
    const prev = data;
    setData({ ...data, tasks: data.tasks.map((x) => (x.id === t.id ? { ...x, status, done: status === "done" } : x)) });
    try {
      await fetch(`/api/tasks/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }).then((r) => {
        if (!r.ok) throw new Error("Could not move task");
      });
    } catch (err) {
      setData(prev);
      toast((err as Error).message, "error");
    }
  }

  async function openPlan() {
    if (!data) return;
    if (data.pageId) return router.push(`/pages/${data.pageId}`);
    setCreatingPlan(true);
    try {
      const tpl = TEMPLATES.find((t) => t.key === "plan")!.make();
      const page = await api<PageMeta>("/api/pages", {
        method: "POST",
        body: { ...tpl, title: `${data.name} — plan`, icon: data.emoji },
      });
      await api(`/api/projects/${data.id}`, { method: "PATCH", body: { pageId: page.id } });
      router.push(`/pages/${page.id}`);
    } catch (err) {
      toast((err as Error).message, "error");
      setCreatingPlan(false);
    }
  }

  if (error && !data) return <ErrorBox message={error} retry={reload} />;
  if (!data)
    return (
      <div className="stack">
        <Skeleton h={160} />
        <Skeleton h={300} />
      </div>
    );

  const total = data.tasks.length;
  const doneN = data.tasks.filter((t) => t.done).length;
  const pct = total ? doneN / total : 0;
  const due = data.status !== "done" ? dueLabel(data.dueDate) : null;

  return (
    <>
      <header className="row" style={{ marginBottom: 12 }}>
        <Link href="/projects" className="icon-btn" aria-label="Back">
          <ChevronLeft size={20} />
        </Link>
        <h1 className="grow ellipsis" style={{ fontSize: 22, margin: 0, letterSpacing: "-0.02em" }}>
          {data.emoji} {data.name}
        </h1>
        <button className="icon-btn" onClick={() => openProject(data)} aria-label="Edit project">
          <Pencil size={17} />
        </button>
      </header>

      <section className="glass hero" style={{ background: `linear-gradient(140deg, ${data.color}44, rgba(255,255,255,.04) 70%)` }}>
        <div className="row" style={{ gap: 16 }}>
          <Ring value={pct} size={78} stroke={7} color={data.color}>
            {Math.round(pct * 100)}%
          </Ring>
          <div className="grow">
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <span className="pill" style={{ background: `${STATUS_INFO[data.status].color}22`, color: STATUS_INFO[data.status].color }}>
                {STATUS_INFO[data.status].label}
              </span>
              {due && <span className={`pill ${due.cls}`}>{due.text}</span>}
            </div>
            <div style={{ fontWeight: 700, fontSize: 17, marginTop: 6 }}>
              {doneN}/{total} tasks done
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              {data.startDate ? `${dayLabel(data.startDate)} → ` : ""}
              {data.dueDate ? dayLabel(data.dueDate) : "No deadline"}
            </div>
          </div>
        </div>
        {data.description && <p style={{ margin: "14px 0 0", fontSize: 14, whiteSpace: "pre-wrap" }}>{data.description}</p>}
        <button className="btn block" style={{ marginTop: 14, height: 44 }} onClick={openPlan} disabled={creatingPlan}>
          <FileText size={17} /> {data.pageId ? "Open plan page" : "Create plan page"}
        </button>
      </section>

      <div className="row" style={{ margin: "18px 0 10px" }}>
        <div className="seg grow">
          <button className={view === "board" ? "on" : ""} onClick={() => setView("board")}>
            Board
          </button>
          <button className={view === "timeline" ? "on" : ""} onClick={() => setView("timeline")}>
            Timeline
          </button>
        </div>
        <button className="btn primary" style={{ height: 46, width: 46, padding: 0 }} onClick={() => openTask(undefined, { projectId: data.id })} aria-label="Add task">
          <Plus size={20} />
        </button>
      </div>

      {total === 0 ? (
        <div className="glass">
          <Empty emoji="🧩" title="Break it into tasks" hint="Add the first step — small and concrete." />
        </div>
      ) : view === "board" ? (
        <div className="board">
          {COLUMNS.map((col, ci) => {
            const items = data.tasks.filter((t) => (t.done ? "done" : t.status) === col.status);
            return (
              <div key={col.status} className="glass column">
                <div className="column-head">
                  <span className="row" style={{ gap: 8 }}>
                    <i style={{ width: 9, height: 9, borderRadius: 9, background: col.color, display: "inline-block" }} />
                    {col.label}
                  </span>
                  <span className="faint">{items.length}</span>
                </div>
                {items.map((t) => {
                  const d = !t.done ? dueLabel(t.due) : null;
                  return (
                    <div key={t.id} className={`kcard ${t.done ? "task-done" : ""}`}>
                      <button className="kcard-body" onClick={() => openTask(t)}>
                        <span className="title" style={{ display: "block" }}>
                          {t.priority === "high" && "🔥 "}
                          {t.title}
                        </span>
                        {d && <span className={`pill ${d.cls}`} style={{ marginTop: 6 }}>{d.text}</span>}
                      </button>
                      <div className="kcard-actions">
                        <button disabled={ci === 0} onClick={() => moveTask(t, COLUMNS[ci - 1].status)} aria-label="Move left">
                          <ChevronLeft size={16} />
                        </button>
                        <button disabled={ci === COLUMNS.length - 1} onClick={() => moveTask(t, COLUMNS[ci + 1].status)} aria-label="Move right">
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <button className="column-add" onClick={() => openTask(undefined, { projectId: data.id, status: col.status })}>
                  <Plus size={15} /> Add
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <Timeline tasks={data.tasks} />
      )}
    </>
  );
}

function Timeline({ tasks }: { tasks: Task[] }) {
  const today = todayISO();
  const weekEnd = addDays(today, 7);
  const twoWeeks = addDays(today, 14);
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const groups: [string, Task[]][] = [
    ["Overdue", open.filter((t) => t.due && t.due < today)],
    ["This week", open.filter((t) => t.due && t.due >= today && t.due <= weekEnd)],
    ["Next week", open.filter((t) => t.due && t.due > weekEnd && t.due <= twoWeeks)],
    ["Later", open.filter((t) => t.due && t.due > twoWeeks)],
    ["No date", open.filter((t) => !t.due)],
    ["Done", tasks.filter((t) => t.done)],
  ];
  return (
    <>
      {groups
        .filter(([, list]) => list.length)
        .map(([name, list]) => (
          <div key={name}>
            <div className="section-title" style={{ marginTop: 14 }}>
              {name} <span className="faint">{list.length}</span>
            </div>
            <div className="glass list">
              {list.map((t) => (
                <TaskRow key={`${t.id}-${t.done}`} task={t} showProject={false} />
              ))}
            </div>
          </div>
        ))}
    </>
  );
}
