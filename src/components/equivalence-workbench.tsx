"use client";

import { useEffect, useState } from "react";
import type { EquivalentSuggestion } from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

export function EquivalenceWorkbench({ swapId }: { swapId: string }) {
  const { notify } = useToast();
  const [pending, setPending] = useState<EquivalentSuggestion[]>([]);
  const [active, setActive] = useState<EquivalentSuggestion | null>(null);
  const [overrideSwapId, setOverrideSwapId] = useState<string | null>(null);
  const effectiveSwapId = overrideSwapId ?? swapId;
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activeRequest = true;
    apiClient
      .listEquivalentSuggestions()
      .then((result) => {
        if (!activeRequest) return;
        setPending(result.suggestions ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!activeRequest) return;
        setError(err instanceof Error ? err.message : "Failed to load suggestions.");
      })
      .finally(() => {
        if (activeRequest) setLoading(false);
      });
    return () => {
      activeRequest = false;
    };
  }, []);

  async function generate() {
    const targetSwapId = effectiveSwapId.trim();
    if (!targetSwapId) {
      notify("Enter or create a Swap ID first.", "error");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiClient.suggestEquivalent(targetSwapId);
      setActive(result.suggestion);
      setPending((current) => [
        result.suggestion,
        ...current.filter((item) => item.id !== result.suggestion.id),
      ]);
      notify("Generated equivalent suggestion");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to suggest equivalence.";
      setError(msg);
      notify(msg, "error");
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
    } catch (err) {
      notify(err instanceof Error ? err.message : "Approval failed.", "error");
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
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <input
            value={effectiveSwapId}
            onChange={(event) => setOverrideSwapId(event.target.value)}
            placeholder="Swap ID"
            className="control w-full px-3 py-2 font-mono text-xs sm:w-40"
          />
          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy}
            className="secondary-button w-full px-4 py-2.5 text-[10px] disabled:opacity-40 sm:w-auto"
          >
            {busy ? "Working…" : "Compile into Permanent Equivalence Rule"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="soft-card border-danger p-3 text-xs text-danger">{error}</p>
      ) : null}

      {loading ? (
        <p className="empty-state text-xs">Loading equivalence suggestions…</p>
      ) : pending.length > 0 ? (
        <div>
          <p className="label mb-3">AI equivalence rules ({pending.length})</p>
          <div className="space-y-2">
            {pending.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(item)}
                className="soft-card soft-card-hover flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left sm:gap-3"
              >
                <span className="min-w-0 break-all font-mono text-[11px] font-semibold text-ink">
                  {item.primarySku} ↔ {item.equivalentSku}
                </span>
                <span
                  className={`status-pill shrink-0 ${
                    item.status === "APPROVED" ? "border-success" : "border-warning"
                  }`}
                >
                  {item.status}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="empty-state text-xs">
          No pending equivalence suggestions yet. Complete or select a swap to compile a rule.
        </p>
      )}

      {active ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1100] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Equivalence review"
        >
          <div className="modal-card max-w-lg">
            <div className="flex items-center justify-between gap-4">
              <h3 className="panel-title">Equivalence review</h3>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="ghost-button px-2 py-1 text-base"
              >
                ✕
              </button>
            </div>
            <div className="soft-card border-accent mt-5 p-4 sm:p-5">
              <p className="break-all text-sm font-semibold text-ink">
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
