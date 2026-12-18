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
    <div className="fixed bottom-4 left-4 z-[1200] rounded-2xl border border-danger/40 bg-paper-bright/95 p-4 shadow-lg backdrop-blur">
      <p className="label text-danger/70">Hidden demo reset · Alt+R</p>
      <button
        type="button"
        onClick={() => {
          void apiClient
            .resetDemo()
            .then(() => notify("Demo state reset", "info"))
            .catch(() => notify("Demo reset failed", "error"));
        }}
        className="secondary-button mt-2 border-danger/40 px-3 py-2 text-[10px] text-danger"
      >
        Reset demo state
      </button>
    </div>
  );
}
