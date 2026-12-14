"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, CornerDownRight, Loader2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { BlockEditor } from "@/components/BlockEditor";
import { Sheet } from "@/components/Sheet";
import { TemplatePicker } from "@/components/TemplatePicker";
import { useConfirm } from "@/components/useConfirm";
import { ErrorBox, Skeleton } from "@/components/rows";
import { api, timeAgo, useData, type Block, type Page, type PageMeta } from "@/lib/client";

const ICONS = ["📄", "📝", "📔", "📚", "💡", "🎯", "🗺️", "🚀", "💼", "🏠", "❤️", "🌱", "🧠", "✈️", "🎨", "🛒", "💰", "📅", "⭐", "🔥"];

export default function PageEditor() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useApp();
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState("📄");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [iconPicker, setIconPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const [subPicker, setSubPicker] = useState(false);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ title, icon, blocks });
  latest.current = { title, icon, blocks };

  const load = useCallback(async () => {
    try {
      const p = await api<Page>(`/api/pages/${id}`);
      setPage(p);
      setTitle(p.title);
      setIcon(p.icon);
      setBlocks(p.blocks);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    async (keepalive = false) => {
      if (!dirty.current) return;
      dirty.current = false;
      setStatus("saving");
      try {
        const res = await fetch(`/api/pages/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(latest.current),
          keepalive,
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Save failed");
        if (!dirty.current) setStatus("saved");
      } catch {
        dirty.current = true;
        setStatus("error");
      }
    },
    [id]
  );

  const touch = () => {
    dirty.current = true;
    setStatus("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(), 700);
  };

  // flush on leave / tab hide
  useEffect(() => {
    const flush = () => save(true);
    const onVis = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
      clearTimeout(timer.current);
      flush();
    };
  }, [save]);

  const back = page?.trail.length ? `/pages/${page.trail[page.trail.length - 1].id}` : "/pages";

  if (error && !page) return <ErrorBox message={error} retry={load} />;
  if (!page)
    return (
      <div className="stack">
        <Skeleton h={50} />
        <Skeleton h={300} />
      </div>
    );

  return (
    <>
      <header className="row" style={{ marginBottom: 10, gap: 8 }}>
        <Link href={back} className="icon-btn" aria-label="Back">
          <ChevronLeft size={20} />
        </Link>
        <div className="grow crumbs">
          <Link href="/pages">Pages</Link>
          {page.trail.map((t) => (
            <span key={t.id}>
              {" / "}
              <Link href={`/pages/${t.id}`}>
                {t.icon} {t.title || "Untitled"}
              </Link>
            </span>
          ))}
        </div>
        <span className="faint" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
          {status === "saving" ? (
            <Loader2 size={14} className="spin" />
          ) : status === "error" ? (
            <button className="red" style={{ background: "none", border: 0, fontSize: 12 }} onClick={() => save()}>
              Retry save
            </button>
          ) : status === "dirty" ? (
            "Editing…"
          ) : (
            "Saved"
          )}
        </span>
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Page options">
          <MoreHorizontal size={19} />
        </button>
      </header>

      <div className="glass doc">
        <button className="doc-icon" onClick={() => setIconPicker(true)} aria-label="Change icon">
          {icon}
        </button>
        <textarea
          className="doc-title"
          rows={1}
          placeholder="Untitled"
          value={title}
          maxLength={300}
          onChange={(e) => {
            setTitle(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${e.target.scrollHeight}px`;
            touch();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        />
        <div className="faint" style={{ fontSize: 12, margin: "2px 2px 12px" }}>
          Edited {timeAgo(page.updatedAt)}
        </div>
        <BlockEditor
          blocks={blocks}
          onChange={(b) => {
            setBlocks(b);
            touch();
          }}
        />
      </div>

      <div className="section-title">
        Sub-pages <button onClick={() => setSubPicker(true)}>+ Add</button>
      </div>
      {page.children.length ? (
        <div className="glass list">
          {page.children.map((c) => (
            <Link key={c.id} href={`/pages/${c.id}`} className="item">
              <span style={{ fontSize: 20 }}>{c.icon}</span>
              <span className="grow title ellipsis">{c.title || "Untitled"}</span>
              <span className="meta">{timeAgo(c.updatedAt)}</span>
            </Link>
          ))}
        </div>
      ) : (
        <button className="glass card tap row" style={{ width: "100%", color: "var(--muted)" }} onClick={() => setSubPicker(true)}>
          <Plus size={18} /> Add a page inside this one
        </button>
      )}

      {iconPicker && (
        <Sheet title="Choose an icon" onClose={() => setIconPicker(false)}>
          <div className="chips">
            {ICONS.map((i) => (
              <button
                key={i}
                className={`chip ${icon === i ? "on" : ""}`}
                style={{ fontSize: 22, padding: "0 10px", height: 46 }}
                onClick={() => {
                  setIcon(i);
                  touch();
                  setIconPicker(false);
                }}
              >
                {i}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {subPicker && <TemplatePicker parentId={page.id} onClose={() => setSubPicker(false)} />}

      {menu && (
        <PageMenu
          page={page}
          onClose={() => setMenu(false)}
          onMoved={() => {
            setMenu(false);
            toast("Page moved");
            load();
          }}
          onDeleted={() => {
            dirty.current = false;
            toast("Page deleted");
            router.push(back);
          }}
        />
      )}
    </>
  );
}

function PageMenu({ page, onClose, onMoved, onDeleted }: { page: Page; onClose: () => void; onMoved: () => void; onDeleted: () => void }) {
  const { toast } = useApp();
  const { data: all } = useData<PageMeta[]>("/api/pages");
  const del = useConfirm();
  const [moving, setMoving] = useState(false);

  // pages that are not this page or inside it
  const descendants = new Set<number>([page.id]);
  let grew = true;
  while (grew && all) {
    grew = false;
    for (const p of all) if (p.parentId && descendants.has(p.parentId) && !descendants.has(p.id)) {
      descendants.add(p.id);
      grew = true;
    }
  }
  const targets = (all ?? []).filter((p) => !descendants.has(p.id));

  async function moveTo(parentId: number | null) {
    try {
      await api(`/api/pages/${page.id}`, { method: "PATCH", body: { parentId } });
      onMoved();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  async function remove() {
    if (!del.tap()) return;
    try {
      await api(`/api/pages/${page.id}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  return (
    <Sheet title={moving ? "Move to…" : "Page options"} onClose={onClose}>
      {moving ? (
        <div className="glass list" style={{ maxHeight: "55dvh", overflowY: "auto" }}>
          <button className="item" onClick={() => moveTo(null)}>
            <span className="emoji">🏠</span>
            <span className="grow title">Top level</span>
          </button>
          {targets.map((p) => (
            <button key={p.id} className="item" onClick={() => moveTo(p.id)}>
              <span className="emoji">{p.icon}</span>
              <span className="grow title ellipsis">{p.title || "Untitled"}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="glass list">
          <button className="item" onClick={() => setMoving(true)}>
            <span className="emoji">
              <CornerDownRight size={18} />
            </span>
            <span className="grow title">Move page</span>
          </button>
          <button className="item" onClick={remove}>
            <span className="emoji">
              <Trash2 size={18} color="var(--red)" />
            </span>
            <span className="grow">
              <span className="title red" style={{ display: "block" }}>
                {del.armed ? "Tap again to delete" : "Delete page"}
              </span>
              <span className="meta">Sub-pages are deleted too</span>
            </span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
