"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import { useToast } from "@/components/toast-provider";

export function DemoReset() {
  const [visible, setVisible] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === "r") setVisible((current) => !current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 z-600 border border-danger bg-panel p-3">
      <p className="label text-danger/70">Hidden demo reset · Alt+R</p>
      <button
        type="button"
        onClick={() => {
          void apiClient
            .resetDemo()
            .then(() => notify("Demo state reset", "info"))
            .catch(() => notify("Demo reset failed", "error"));
        }}
        className="mt-2 border border-danger px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-danger"
      >
        Reset demo state
      </button>
    </div>
  );
}
