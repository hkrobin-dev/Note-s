"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { STATUS_INFO } from "@/components/ProjectSheet";
import { Empty, ErrorBox, Ring, Skeleton } from "@/components/rows";
import { dueLabel, useData, type Project } from "@/lib/client";

export default function ProjectsPage() {
  const { openProject } = useApp();
  const { data, error, reload } = useData<Project[]>("/api/projects");
  const open = data?.filter((p) => p.status !== "done") ?? [];
  const done = data?.filter((p) => p.status === "done") ?? [];

  const card = (p: Project) => {
    const pct = p.taskCount ? (p.doneCount ?? 0) / p.taskCount : 0;
    const due = p.status !== "done" ? dueLabel(p.dueDate) : null;
    return (
      <Link key={p.id} href={`/projects/${p.id}`} className="glass card tap project-card" style={{ ["--pc" as string]: p.color }}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <span className="emoji" style={{ background: `${p.color}2a`, borderColor: `${p.color}55` }}>
            {p.emoji}
          </span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="title ellipsis" style={{ fontWeight: 700, fontSize: 16 }}>
              {p.name}
            </div>
            <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              <span className="pill" style={{ background: `${STATUS_INFO[p.status].color}22`, color: STATUS_INFO[p.status].color }}>
                {STATUS_INFO[p.status].label}
              </span>
              {due && <span className={`pill ${due.cls}`}>{due.text}</span>}
            </div>
          </div>
          <Ring value={pct} size={48} color={p.color}>
            {Math.round(pct * 100)}%
          </Ring>
        </div>
        {p.description && (
          <p className="muted ellipsis" style={{ margin: "10px 0 0", fontSize: 13.5 }}>
            {p.description}
          </p>
        )}
        <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>
          {p.taskCount ? `${p.doneCount}/${p.taskCount} tasks done${p.doingCount ? ` · ${p.doingCount} in progress` : ""}` : "No tasks yet"}
        </div>
      </Link>
    );
  };

  return (
    <>
      <header className="header">
        <div>
          <h1>Projects</h1>
          <div className="sub">{data ? `${open.length} open` : "Plan big things"}</div>
        </div>
        <button className="icon-btn" onClick={() => openProject()} aria-label="New project">
          <Plus size={20} />
        </button>
      </header>
      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <div className="stack">
          <Skeleton h={120} />
          <Skeleton h={120} />
        </div>
      ) : data.length === 0 ? (
        <div className="glass">
          <Empty emoji="🗺️" title="No projects yet" hint="Plan a goal, break it into tasks, move them across the board." />
          <div style={{ padding: "0 16px 18px" }}>
            <button className="btn primary block" onClick={() => openProject()}>
              Start a project
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="stack">{open.map(card)}</div>
          {done.length > 0 && (
            <>
              <div className="section-title">Completed</div>
              <div className="stack" style={{ opacity: 0.75 }}>
                {done.map(card)}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
