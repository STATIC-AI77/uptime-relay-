"use client";

import { useEffect, useState } from "react";
import type { EquivalentSuggestion } from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

export function EquivalenceWorkbench({ swapId }: { swapId: string }) {
  const { notify } = useToast();
  const [pending, setPending] = useState<EquivalentSuggestion[]>([]);
  const [active, setActive] = useState<EquivalentSuggestion | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let activeRequest = true;
    apiClient
      .listEquivalentSuggestions()
      .then((result) => {
        if (activeRequest) setPending(result.suggestions);
      })
      .catch(() => undefined);
    return () => {
      activeRequest = false;
    };
  }, []);

  async function generate() {
    setBusy(true);
    try {
      const result = await apiClient.suggestEquivalent(swapId);
      setActive(result.suggestion);
      setPending((current) =>
        [result.suggestion, ...current.filter((item) => item.id !== result.suggestion.id)],
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to suggest equivalence.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!active) return;
    setBusy(true);
    try {
      const result = await apiClient.approveEquivalentSuggestion(active.id);
      setActive(result.suggestion);
      setPending((current) =>
        current.map((item) => (item.id === result.suggestion.id ? result.suggestion : item)),
      );
      notify("Rule added to Tier-2 Equivalence Matrix");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Approval failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="label">Self-learning equivalence flywheel</p>
          <p className="mt-1 text-[11px] text-white/45">
            Compile fuzzy AI resolutions into deterministic Tier-2 rules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={busy}
          className="border border-accent px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-accent disabled:opacity-40"
        >
          {busy ? "Working…" : "Compile into Permanent Equivalence Rule"}
        </button>
      </div>
      {pending.length > 0 ? (
        <div>
          <p className="label mb-2">Pending AI rules</p>
          <div className="space-y-2">
            {pending.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(item)}
                className="flex w-full items-center justify-between gap-3 border border-edge bg-black/20 p-3 text-left hover:border-accent"
              >
                <span className="text-[11px] text-white">
                  {item.primarySku} ↔ {item.equivalentSku}
                </span>
                <span
                  className={`status-pill ${
                    item.status === "APPROVED" ? "border-success text-success" : "border-warning text-warning"
                  }`}
                >
                  {item.status}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {active ? (
        <div className="fixed inset-0 z-500 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg border border-accent bg-panel p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-accent">
                Equivalence review
              </h3>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="text-white/50 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="mt-5 border border-edge bg-black/30 p-4">
              <p className="text-sm text-white">
                {active.primarySku} <span className="text-accent">↔</span> {active.equivalentSku}
              </p>
              <p className="mt-1 text-[11px] text-white/45">
                {active.primaryBrand} ↔ {active.equivalentBrand} · {active.category}
              </p>
              <div className="mt-3 flex flex-wrap gap-1">
                {Object.entries(active.specs).map(([key, value]) => (
                  <span key={key} className="border border-edge px-2 py-0.5 text-[9px] text-white/55">
                    {key}: {value}
                  </span>
                ))}
                <span className="border border-success px-2 py-0.5 text-[9px] text-success">
                  {Math.round(active.compatibilityScore * 100)}% compatibility
                </span>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-white/55">{active.notes}</p>
            </div>
            <button
              type="button"
              onClick={() => void approve()}
              disabled={busy || active.status === "APPROVED"}
              className="mt-5 w-full bg-accent py-3 text-xs font-bold uppercase tracking-[0.12em] text-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              {active.status === "APPROVED" ? "Approved" : "Approve & Save to Cluster Graph"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
