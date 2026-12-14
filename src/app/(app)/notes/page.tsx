"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { Empty, ErrorBox, NoteCard, Skeleton } from "@/components/rows";
import { useData, type Note } from "@/lib/client";

export default function NotesPage() {
  const { openNote } = useApp();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, reload } = useData<Note[]>(`/api/notes${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`);
  const pinned = data?.filter((n) => n.pinned) ?? [];
  const others = data?.filter((n) => !n.pinned) ?? [];

  return (
    <>
      <header className="header">
        <div>
          <h1>Notes</h1>
          <div className="sub">{data ? `${data.length} note${data.length === 1 ? "" : "s"}` : "Your daily journal"}</div>
        </div>
        <button className="icon-btn" onClick={() => openNote()} aria-label="New note">
          <Plus size={20} />
        </button>
      </header>

      <div className="search" style={{ marginBottom: 14 }}>
        <Search size={18} />
        <input className="input glass" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <div className="notes-grid">
          {[120, 170, 140, 100].map((h, i) => (
            <div key={i} style={{ marginBottom: 10 }}>
              <Skeleton h={h} />
            </div>
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="glass">
          {debounced ? (
            <Empty emoji="🔍" title="No notes found" hint={`Nothing matches “${debounced}”`} />
          ) : (
            <>
              <Empty emoji="📝" title="No notes yet" hint="Capture thoughts, ideas, your day…" />
              <div style={{ padding: "0 16px 18px" }}>
                <button className="btn primary block" onClick={() => openNote()}>
                  Write a note
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <div className="section-title" style={{ marginTop: 4 }}>
                📌 Pinned
              </div>
              <div className="notes-grid">
                {pinned.map((n) => (
                  <NoteCard key={n.id} note={n} />
                ))}
              </div>
              {others.length > 0 && <div className="section-title">Others</div>}
            </>
          )}
          <div className="notes-grid">
            {others.map((n) => (
              <NoteCard key={n.id} note={n} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
