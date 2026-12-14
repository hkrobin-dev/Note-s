"use client";

import Link from "next/link";
import { CheckSquare, FileText, FolderKanban, NotebookPen, Settings, Sparkles } from "lucide-react";

const TILES = [
  { href: "/ask", label: "Ask AI", hint: "Questions about your life", icon: Sparkles, color: "#facc15", wide: true },
  { href: "/notes", label: "Notes", hint: "Quick daily journal", icon: NotebookPen, color: "#a78bfa" },
  { href: "/pages", label: "Pages", hint: "Notion-style docs", icon: FileText, color: "#60a5fa" },
  { href: "/projects", label: "Projects", hint: "Plans & boards", icon: FolderKanban, color: "#f472b6" },
  { href: "/tasks", label: "Tasks", hint: "Your to-do list", icon: CheckSquare, color: "#22d3ee" },
  { href: "/settings", label: "Settings", hint: "Budget, alerts, backup", icon: Settings, color: "#94a3b8", wide: true },
];

export default function SpacePage() {
  return (
    <>
      <header className="header">
        <div>
          <h1>Space</h1>
          <div className="sub">Everything in one place</div>
        </div>
      </header>
      <div className="space-grid">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className={`glass tile tap ${t.wide ? "wide" : ""}`}>
            <span className="ic" style={{ background: `${t.color}2a`, color: t.color, boxShadow: `0 8px 26px -10px ${t.color}` }}>
              <t.icon size={22} />
            </span>
            <span>
              <strong>{t.label}</strong>
              <small>{t.hint}</small>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
