"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export function Sheet({
  title,
  onClose,
  children,
  full,
  actions,
}: {
  title?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  full?: boolean;
  actions?: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet glass ${full ? "full" : ""}`} role="dialog" aria-modal="true">
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <div className="row" style={{ gap: 8 }}>
            {actions}
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={19} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
