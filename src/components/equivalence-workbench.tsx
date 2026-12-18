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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="label">Self-learning equivalence flywheel</p>
          <p className="mt-1 text-[11px] text-ink-soft">
            Compile fuzzy AI resolutions into deterministic Tier-2 rules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={busy}
          className="secondary-button px-4 py-2.5 text-[10px] disabled:opacity-40"
        >
          {busy ? "Working…" : "Compile into Permanent Equivalence Rule"}
        </button>
      </div>
      {pending.length > 0 ? (
        <div>
          <p className="label mb-3">Pending AI rules</p>
          <div className="space-y-2">
            {pending.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(item)}
                className="soft-card soft-card-hover flex w-full items-center justify-between gap-3 p-3 text-left"
              >
                <span className="font-mono text-[11px] font-semibold text-ink">
                  {item.primarySku} ↔ {item.equivalentSku}
                </span>
                <span
                  className={`status-pill ${
                    item.status === "APPROVED" ? "border-success" : "border-warning"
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
        <div
          className="modal-backdrop fixed inset-0 z-[1100] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Equivalence review"
        >
          <div className="modal-card max-w-lg">
            <div className="flex items-center justify-between gap-4">
              <h3 className="panel-title">
                Equivalence review
              </h3>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="ghost-button px-2 py-1 text-base"
              >
                ✕
              </button>
            </div>
            <div className="soft-card border-accent mt-5 p-5">
              <p className="text-sm font-semibold text-ink">
                {active.primarySku} <span className="text-accent">↔</span> {active.equivalentSku}
              </p>
              <p className="mt-1 text-[11px] text-ink-soft">
                {active.primaryBrand} ↔ {active.equivalentBrand} · {active.category}
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {Object.entries(active.specs).map(([key, value]) => (
                  <span key={key} className="chip">
                    {key}: {value}
                  </span>
                ))}
                <span className="status-pill border-success">
                  {Math.round(active.compatibilityScore * 100)}% compatibility
                </span>
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-ink-soft">{active.notes}</p>
            </div>
            <button
              type="button"
              onClick={() => void approve()}
              disabled={busy || active.status === "APPROVED"}
              className="primary-button mt-5 w-full py-3 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {active.status === "APPROVED" ? "Approved" : "Approve & Save to Cluster Graph"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
