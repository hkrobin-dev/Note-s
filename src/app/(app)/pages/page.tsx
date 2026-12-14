"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Search } from "lucide-react";
import { TemplatePicker } from "@/components/TemplatePicker";
import { Empty, ErrorBox, Skeleton } from "@/components/rows";
import { timeAgo, useData, type PageMeta } from "@/lib/client";

export default function PagesPage() {
  const { data, error, reload } = useData<PageMeta[]>("/api/pages");
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());

  const children = useMemo(() => {
    const m = new Map<number | null, PageMeta[]>();
    for (const p of data ?? []) m.set(p.parentId, [...(m.get(p.parentId) ?? []), p]);
    for (const list of m.values()) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return m;
  }, [data]);

  const matches = q.trim() ? (data ?? []).filter((p) => (p.title || "Untitled").toLowerCase().includes(q.trim().toLowerCase())) : null;

  const row = (p: PageMeta, depth: number): React.ReactNode => {
    const kids = children.get(p.id) ?? [];
    const expanded = open.has(p.id);
    return (
      <div key={p.id}>
        <div className="item" style={{ paddingLeft: 10 + depth * 18 }}>
          <button
            className="tree-toggle"
            style={{ visibility: kids.length ? "visible" : "hidden", transform: expanded ? "rotate(90deg)" : "none" }}
            onClick={() => {
              const next = new Set(open);
              if (expanded) next.delete(p.id);
              else next.add(p.id);
              setOpen(next);
            }}
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            <ChevronRight size={16} />
          </button>
          <Link href={`/pages/${p.id}`} className="row grow" style={{ minWidth: 0 }}>
            <span style={{ fontSize: 20 }}>{p.icon}</span>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="title ellipsis" style={{ display: "block" }}>
                {p.title || "Untitled"}
              </span>
              <span className="meta">
                {timeAgo(p.updatedAt)}
                {kids.length ? ` · ${kids.length} sub-page${kids.length > 1 ? "s" : ""}` : ""}
              </span>
            </span>
          </Link>
        </div>
        {expanded && kids.map((k) => row(k, depth + 1))}
      </div>
    );
  };

  const roots = children.get(null) ?? [];

  return (
    <>
      <header className="header">
        <div>
          <h1>Pages</h1>
          <div className="sub">Your Notion-style workspace</div>
        </div>
        <button className="icon-btn" onClick={() => setPicker(true)} aria-label="New page">
          <Plus size={20} />
        </button>
      </header>

      <div className="search" style={{ marginBottom: 14 }}>
        <Search size={18} />
        <input className="input glass" placeholder="Find a page" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {error && !data ? (
        <ErrorBox message={error} retry={reload} />
      ) : !data ? (
        <Skeleton h={220} />
      ) : data.length === 0 ? (
        <div className="glass">
          <Empty emoji="📄" title="No pages yet" hint="Docs, plans, journals, lists — nest them like Notion." />
          <div style={{ padding: "0 16px 18px" }}>
            <button className="btn primary block" onClick={() => setPicker(true)}>
              Create a page
            </button>
          </div>
        </div>
      ) : matches ? (
        <div className="glass list">
          {matches.length ? matches.map((p) => row(p, 0)) : <Empty emoji="🔍" title="No page found" />}
        </div>
      ) : (
        <div className="glass list">
          {roots.map((p) => row(p, 0))}
        </div>
      )}

      {picker && <TemplatePicker parentId={null} onClose={() => setPicker(false)} />}
    </>
  );
}
