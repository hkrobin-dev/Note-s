"use client";

import { useEffect, useState } from "react";

/** Two-tap confirm for destructive buttons (no native confirm dialogs). */
export function useConfirm() {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return {
    armed,
    /** returns true when the action should run */
    tap() {
      if (armed) return true;
      setArmed(true);
      return false;
    },
  };
}
