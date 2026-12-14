"use client";

import { useApp } from "./AppShell";
import { Sheet } from "./Sheet";
import { TEMPLATES } from "@/lib/templates";

export function TemplatePicker({ parentId, onClose }: { parentId: number | null; onClose: () => void }) {
  const { newPage } = useApp();
  return (
    <Sheet title="New page" onClose={onClose}>
      <div className="glass list" style={{ background: "rgba(255,255,255,.04)" }}>
        {TEMPLATES.map((t) => (
          <button key={t.key} className="item" onClick={() => newPage(parentId, t.make())}>
            <span className="emoji">{t.icon}</span>
            <span className="grow">
              <span className="title" style={{ display: "block" }}>
                {t.name}
              </span>
              <span className="meta">{t.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

