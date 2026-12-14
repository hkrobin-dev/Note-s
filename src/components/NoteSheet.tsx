"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Pin, Trash2 } from "lucide-react";
import { api, MOODS, type Note } from "@/lib/client";
import { Sheet } from "./Sheet";
import { useApp } from "./AppShell";
import { useConfirm } from "./useConfirm";

export function NoteSheet({ note, onClose }: { note?: Note; onClose: () => void }) {
  const { toast } = useApp();
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [mood, setMood] = useState<string | null>(note?.mood ?? null);
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [busy, setBusy] = useState(false);
  const del = useConfirm();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [body]);

  const dirty =
    !note
      ? Boolean(title.trim() || body.trim())
      : title !== note.title || body !== note.body || mood !== note.mood || pinned !== note.pinned;

  async function save() {
    if (!dirty) return onClose();
    setBusy(true);
    try {
      const payload = { title: title.trim(), body, mood, pinned };
      if (note) await api(`/api/notes/${note.id}`, { method: "PATCH", body: payload });
      else await api(`/api/notes`, { method: "POST", body: payload });
      toast("Note saved ✍️");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  async function remove() {
    if (!note || !del.tap()) return;
    setBusy(true);
    try {
      await api(`/api/notes/${note.id}`, { method: "DELETE" });
      toast("Note deleted");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
      setBusy(false);
    }
  }

  const when = note ? new Date(note.createdAt) : new Date();

  return (
    <Sheet
      full
      title={
        <span className="muted" style={{ fontSize: 14, fontWeight: 600 }}>
          {when.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        </span>
      }
      onClose={save}
      actions={
        <>
          {note && (
            <button className={`icon-btn ${del.armed ? "on" : ""}`} onClick={remove} aria-label="Delete note" disabled={busy}>
              <Trash2 size={18} color={del.armed ? "var(--red)" : undefined} />
            </button>
          )}
          <button className={`icon-btn ${pinned ? "on" : ""}`} onClick={() => setPinned(!pinned)} aria-label="Pin note">
            <Pin size={18} />
          </button>
        </>
      }
    >
      <div style={{ flex: 1, overflowY: "auto" }}>
        <input
          className="note-title-input"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={300}
        />
        <textarea
          ref={bodyRef}
          className="note-body-input"
          placeholder="What's on your mind today?"
          autoFocus={!note}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div style={{ paddingTop: 10 }}>
        <div className="chips" style={{ flexWrap: "nowrap", overflowX: "auto", paddingBottom: 10 }}>
          {MOODS.map((m) => (
            <button
              key={m}
              className={`chip ${mood === m ? "on" : ""}`}
              style={{ fontSize: 20, padding: "0 10px", flex: "none" }}
              onClick={() => setMood(mood === m ? null : m)}
              aria-label={`Mood ${m}`}
            >
              {m}
            </button>
          ))}
        </div>
        <button className="btn primary block" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={18} className="spin" /> : <><Check size={18} /> Done</>}
        </button>
      </div>
    </Sheet>
  );
}
