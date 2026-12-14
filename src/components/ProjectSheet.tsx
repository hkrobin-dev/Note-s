"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { api, COLORS, type Project, type ProjectStatus } from "@/lib/client";
import { Sheet } from "./Sheet";
import { useApp } from "./AppShell";
import { useConfirm } from "./useConfirm";

const EMOJI = ["🚀", "💼", "🏠", "📱", "🎓", "💰", "✈️", "🎨", "🛠️", "📈", "❤️", "🌱"];
export const STATUS_INFO: Record<ProjectStatus, { label: string; color: string }> = {
  planning: { label: "Planning", color: "#60a5fa" },
  active: { label: "Active", color: "#34d399" },
  paused: { label: "Paused", color: "#fbbf24" },
  done: { label: "Done", color: "#a78bfa" },
};

export function ProjectSheet({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { toast } = useApp();
  const router = useRouter();
  const [name, setName] = useState(project?.name ?? "");
  const [emoji, setEmoji] = useState(project?.emoji ?? "🚀");
  const [color, setColor] = useState(project?.color ?? COLORS[1]);
  const [description, setDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? "active");
  const [startDate, setStart] = useState(project?.startDate ?? "");
  const [dueDate, setDue] = useState(project?.dueDate ?? "");
  const [busy, setBusy] = useState(false);
  const del = useConfirm();

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!name.trim()) return toast("Give the project a name", "error");
    setBusy(true);
    try {
      const body = { name: name.trim(), emoji, color, description, status, startDate: startDate || null, dueDate: dueDate || null };
      if (project) {
        await api(`/api/projects/${project.id}`, { method: "PATCH", body });
        toast("Project saved");
        onClose();
      } else {
        const created = await api<Project>(`/api/projects`, { method: "POST", body });
        toast("Project created 🚀");
        onClose();
        router.push(`/projects/${created.id}`);
      }
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function remove() {
    if (!project || !del.tap()) return;
    setBusy(true);
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      toast("Project deleted");
      onClose();
      router.push("/projects");
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  return (
    <Sheet title={project ? "Edit project" : "New project"} onClose={onClose}>
      <form onSubmit={save}>
        <div className="row">
          <span className="emoji" style={{ width: 52, height: 52, fontSize: 26, background: `${color}30`, borderColor: `${color}55` }}>
            {emoji}
          </span>
          <input className="input grow" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus={!project} />
        </div>

        <label className="field-label">Icon & color</label>
        <div className="chips">
          {EMOJI.map((e) => (
            <button type="button" key={e} className={`chip ${emoji === e ? "on" : ""}`} style={{ fontSize: 19, padding: "0 9px" }} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 10, marginTop: 10 }}>
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              style={{ width: 30, height: 30, borderRadius: 99, background: c, border: color === c ? "3px solid white" : "3px solid transparent" }}
            />
          ))}
        </div>

        <label className="field-label">Goal / description</label>
        <textarea
          className="textarea"
          style={{ minHeight: 70 }}
          placeholder="What does done look like?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={5000}
        />

        <label className="field-label">Status</label>
        <div className="seg">
          {(Object.keys(STATUS_INFO) as ProjectStatus[]).map((s) => (
            <button type="button" key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)} style={{ fontSize: 13 }}>
              {STATUS_INFO[s].label}
            </button>
          ))}
        </div>

        <div className="grid2">
          <div>
            <label className="field-label">Start</label>
            <input className="input" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Deadline</label>
            <input className="input" type="date" value={dueDate} onChange={(e) => setDue(e.target.value)} />
          </div>
        </div>

        <div className="row" style={{ marginTop: 20 }}>
          {project && (
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>
              <Trash2 size={18} />
              {del.armed ? "Delete all?" : ""}
            </button>
          )}
          <button className="btn primary grow" disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" /> : project ? "Save" : "Create project"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
