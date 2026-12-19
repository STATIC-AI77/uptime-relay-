"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import { useToast } from "@/components/toast-provider";

export function DemoReset() {
  const [visible, setVisible] = useState(false);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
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
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 z-[1200] rounded-2xl border border-danger/40 bg-paper-bright/95 p-4 shadow-lg backdrop-blur sm:left-4 sm:right-auto sm:w-[19rem]">
      <div className="flex items-center justify-between gap-2">
        <p className="label text-danger/80">Admin demo reset · Alt+R</p>
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="text-xs text-muted hover:text-ink"
          aria-label="Close demo reset"
        >
          ✕
        </button>
      </div>
      {!apiClient.isMock ? (
        <input
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          placeholder="Reset secret (optional if required)"
          className="control mt-2 w-full px-3 py-1.5 text-xs"
        />
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void apiClient
            .resetDemo(secret.trim() || undefined)
            .then(() => {
              notify("Demo state reset", "info");
              setSecret("");
            })
            .catch((error: unknown) =>
              notify(
                error instanceof Error ? error.message : "Demo reset failed",
                "error",
              ),
            )
            .finally(() => setBusy(false));
        }}
        className="secondary-button mt-2 w-full border-danger/40 px-3 py-2 text-[10px] text-danger disabled:opacity-50"
      >
        {busy ? "Resetting…" : "Reset demo state"}
      </button>
    </div>
  );
}
