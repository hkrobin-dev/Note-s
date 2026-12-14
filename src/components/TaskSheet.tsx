"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { api, toISODate, todayISO, useData, type Priority, type Project, type Task, type TaskStatus } from "@/lib/client";
import { Sheet } from "./Sheet";
import { useApp } from "./AppShell";
import { useConfirm } from "./useConfirm";

const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", normal: "Normal", high: "🔥 High" };
const STATUS_LABEL: Record<TaskStatus, string> = { todo: "To do", doing: "Doing", done: "Done" };

export function TaskSheet({
  task,
  projectId: initialProject,
  status: initialStatus,
  onClose,
}: {
  task?: Task;
  projectId?: number;
  status?: TaskStatus;
  onClose: () => void;
}) {
  const { toast } = useApp();
  const { data: projects } = useData<Project[]>("/api/projects");
  const [title, setTitle] = useState(task?.title ?? "");
  const [due, setDue] = useState(task?.due ?? "");
  const [projectId, setProjectId] = useState<number | null>(task?.projectId ?? initialProject ?? null);
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? initialStatus ?? "todo");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "normal");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const del = useConfirm();

  const tomorrow = toISODate(new Date(Date.now() + 864e5));
  const nextWeek = toISODate(new Date(Date.now() + 7 * 864e5));
  const presets = [
    { label: "No date", value: "" },
    { label: "Today", value: todayISO() },
    { label: "Tomorrow", value: tomorrow },
    { label: "Next week", value: nextWeek },
  ];
  const openProjects = (projects ?? []).filter((p) => p.status !== "done" || p.id === projectId);

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!title.trim()) return toast("Write the task first", "error");
    setBusy(true);
    try {
      const body = { title: title.trim(), due: due || null, projectId, status, priority, notes };
      if (task) await api(`/api/tasks/${task.id}`, { method: "PATCH", body });
      else await api(`/api/tasks`, { method: "POST", body });
      toast(task ? "Saved" : "Task added ✅");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function remove() {
    if (!task || !del.tap()) return;
    setBusy(true);
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      toast("Task deleted");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Sheet title={task ? "Edit task" : "New task"} onClose={onClose}>
      <form onSubmit={save}>
        <input
          className="input"
          placeholder="What needs doing?"
          autoFocus={!task}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={300}
        />

        <label className="field-label">Due</label>
        <div className="chips">
          {presets.map((p) => (
            <button type="button" key={p.label} className={`chip ${due === p.value ? "on" : ""}`} onClick={() => setDue(p.value)}>
              {p.label}
            </button>
          ))}
        </div>
        <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} style={{ marginTop: 10 }} />

        <label className="field-label">Priority</label>
        <div className="seg">
          {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
            <button type="button" key={p} className={priority === p ? "on" : ""} onClick={() => setPriority(p)}>
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>

        {openProjects.length > 0 && (
          <>
            <label className="field-label">Project</label>
            <div className="chips">
              <button type="button" className={`chip ${projectId === null ? "on" : ""}`} onClick={() => setProjectId(null)}>
                None
              </button>
              {openProjects.map((p) => (
                <button type="button" key={p.id} className={`chip ${projectId === p.id ? "on" : ""}`} onClick={() => setProjectId(p.id)}>
                  {p.emoji} {p.name}
                </button>
              ))}
            </div>
          </>
        )}

        {projectId !== null && (
          <>
            <label className="field-label">Board column</label>
            <div className="seg">
              {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                <button type="button" key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </>
        )}

        <label className="field-label">Notes</label>
        <textarea
          className="textarea"
          style={{ minHeight: 80 }}
          placeholder="Details, links, steps…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={5000}
        />

        <div className="row" style={{ marginTop: 20 }}>
          {task && (
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>
              <Trash2 size={18} />
              {del.armed ? "Sure?" : ""}
            </button>
          )}
          <button className="btn primary grow" disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" /> : task ? "Save changes" : "Add task"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
