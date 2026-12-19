"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { MarketplaceSwap, SwapLifecycleStatus } from "../../contract/types";
import { useOrg } from "@/components/org-provider";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { patchWorkflowState, readWorkflowState } from "@/lib/workflow-state";

const ALL_STATUSES: SwapLifecycleStatus[] = [
  "OPEN",
  "PINGING",
  "CONFIRMED",
  "ESCROW_LOCKED",
  "RGP_ISSUED",
  "RESTOCK_ORDERED",
  "COMPLETED",
  "CANCELLED",
];

const PIPELINE_STEPS: SwapLifecycleStatus[] = [
  "OPEN",
  "PINGING",
  "CONFIRMED",
  "ESCROW_LOCKED",
  "RGP_ISSUED",
  "RESTOCK_ORDERED",
  "COMPLETED",
];

export function SwapConsole({
  crisisId: propCrisisId,
  pingId: propPingId,
  lenderUnitId: propLenderUnitId,
  sku: propSku,
  partMrpInr: propPartMrpInr = 1450,
  tier: propTier = 1,
  onSwapChange,
  onRgpIssued,
}: {
  crisisId?: string;
  pingId?: string;
  lenderUnitId?: string;
  sku?: string;
  partMrpInr?: number;
  tier?: 1 | 2 | 3;
  onSwapChange?: (swap: MarketplaceSwap) => void;
  onRgpIssued?: (token: string) => void;
}) {
  const { notify } = useToast();
  const { unitId } = useOrg();
  const [swap, setSwap] = useState<MarketplaceSwap | null>(null);
  const [swapIdInput, setSwapIdInput] = useState("");
  const [nextStatus, setNextStatus] = useState<SwapLifecycleStatus>("ESCROW_LOCKED");
  const [rgpToken, setRgpToken] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readWorkflowState();
      if (saved.swapId) setSwapIdInput(saved.swapId);
      if (saved.rgpToken) setRgpToken(saved.rgpToken);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const currentStatus = (swap?.status as SwapLifecycleStatus | undefined) ?? "CONFIRMED";
  const stepIndex = Math.max(0, PIPELINE_STEPS.indexOf(currentStatus));

  async function createSwap() {
    const saved = readWorkflowState();
    const crisisId = propCrisisId ?? saved.crisisId;
    const pingId = propPingId ?? saved.lastPingId;
    const lenderUnitId = propLenderUnitId ?? saved.lenderUnitId;
    const sku = propSku ?? saved.sku ?? "SKF-6205-2RS";
    const mrp = propPartMrpInr || saved.partMrpInr || 1450;

    if (!crisisId || !pingId || !lenderUnitId) {
      notify(
        "Run Crisis Search and broadcast a Smart Ping first (or enter an existing Swap ID).",
        "error",
      );
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.createSwap({
        crisisId,
        pingId,
        borrowerUnitId: unitId,
        lenderUnitId,
        sku,
        tier: propTier,
        partMrpInr: mrp,
      });
      setSwap(res.swap);
      setSwapIdInput(res.swap.id);
      patchWorkflowState({ swapId: res.swap.id, swapStatus: res.swap.status });
      onSwapChange?.(res.swap);
      setOpen(true);
      notify(`Swap ${res.swap.id} created (${res.swap.status})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create swap.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function transition(targetStatus: SwapLifecycleStatus) {
    const activeId = swap?.id ?? swapIdInput.trim();
    if (!activeId) {
      notify("Create a swap or enter a valid Swap ID first.", "error");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.transitionSwap(activeId, { nextStatus: targetStatus });
      setSwap(res.swap);
      setSwapIdInput(res.swap.id);
      patchWorkflowState({ swapId: res.swap.id, swapStatus: res.swap.status });
      onSwapChange?.(res.swap);
      notify(`Swap ${res.swap.id} transitioned to ${res.swap.status}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transition rejected by backend.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function issueRgp() {
    const activeId = swap?.id ?? swapIdInput.trim();
    if (!activeId) {
      notify("Create or select a swap before issuing an RGP.", "error");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.generateRgp(activeId);
      const token = res.gatePass.token;
      setRgpToken(token);
      if (res.swap) {
        setSwap(res.swap);
        onSwapChange?.(res.swap);
      }
      patchWorkflowState({ rgpToken: token, swapId: activeId });
      onRgpIssued?.(token);
      setOpen(false);
      notify(`RGP issued: ${token}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate RGP.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="soft-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <p className="label">Swap lifecycle state</p>
          <span className="chip purple-badge max-w-full break-all whitespace-normal sm:whitespace-nowrap">
            {swap ? `${swap.id} · ${swap.status}` : swapIdInput ? `Active: ${swapIdInput}` : "Ready"}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
          {PIPELINE_STEPS.map((step, index) => (
            <div key={step} className="flex items-center gap-1.5 sm:gap-2">
              <span
                className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] sm:px-3 sm:py-1.5 sm:tracking-[0.12em] ${
                  index === stepIndex
                    ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm ring-2 ring-purple/30"
                    : index < stepIndex
                      ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm"
                      : "border-edge bg-paper-bright text-muted"
                }`}
              >
                {step.replace(/_/g, " ")}
              </span>
              {index < PIPELINE_STEPS.length - 1 ? (
                <span className="text-muted/60">→</span>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-edge/70">
          <div
            className="h-full rounded-full bg-forest-main transition-[width] duration-700"
            style={{ width: `${((stepIndex + 1) / PIPELINE_STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {error ? (
        <p className="soft-card border-danger p-3 text-xs text-danger">{error}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <input
          value={swapIdInput}
          onChange={(event) => setSwapIdInput(event.target.value)}
          placeholder="Active Swap ID (auto-filled after booking/creation)"
          className="control px-3 py-2 text-xs font-mono"
        />
        <select
          value={nextStatus}
          onChange={(event) => setNextStatus(event.target.value as SwapLifecycleStatus)}
          className="control px-3 py-2 text-xs"
        >
          {ALL_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy || !swapIdInput.trim()}
          onClick={() => void transition(nextStatus)}
          className="secondary-button px-4 py-2 text-[10px]"
        >
          {busy ? "Updating…" : "Transition status"}
        </button>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void createSwap()}
          className="primary-button w-full px-4 py-2.5 text-[11px] sm:w-auto"
        >
          {busy ? "Working…" : "Create Atomic Swap"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="secondary-button w-full px-4 py-2.5 text-[11px] sm:w-auto"
        >
          Review 3-way confirmation
        </button>
        <button
          type="button"
          disabled={busy || !swapIdInput.trim()}
          onClick={() => void issueRgp()}
          className="secondary-button w-full px-4 py-2.5 text-[11px] sm:w-auto"
        >
          Issue QR Gate Pass
        </button>
        <Link
          href={`/rgp/${encodeURIComponent(rgpToken || "RGP-DEMO-7F3A")}`}
          className="ghost-button w-full px-4 py-2.5 text-[11px] sm:w-auto"
        >
          {rgpToken ? `Open RGP ${rgpToken} →` : "Open QR gate pass →"}
        </Link>
      </div>

      {open ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1100] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="3-way atomic swap confirmation"
        >
          <div className="modal-card max-w-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
              <div>
                <p className="label text-purple">Escrow workflow</p>
                <h3 className="mt-2 text-xl font-bold tracking-[-0.03em] text-ink">
                  3-way atomic swap confirmation
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Confirm the escrow lock, seller payout, and replacement purchase order before issuing the gate pass.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="secondary-button h-10 w-10 px-0 text-base"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="mt-5 space-y-3">
              {[
                {
                  label: "Escrow lock",
                  detail: `Part MRP ₹${(swap?.partMrpInr ?? propPartMrpInr).toLocaleString("en-IN")} + bounty ₹${(swap?.bountyInr ?? Math.round(propPartMrpInr * 0.15)).toLocaleString("en-IN")}`,
                  amount: `₹${(swap?.escrowInr ?? Math.round(propPartMrpInr * 1.15)).toLocaleString("en-IN")}`,
                },
                {
                  label: "Factory B payout",
                  detail: "Instant credits released to storekeeper ledger on confirmation",
                  amount: `₹${(swap?.escrowInr ?? Math.round(propPartMrpInr * 1.15)).toLocaleString("en-IN")}`,
                },
                {
                  label: "Distributor restock PO",
                  detail: swap?.id ? `Automated replacement linked to ${swap.id}` : "Automated wholesale replacement order",
                  amount: swap?.status ?? "Pending",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="soft-card flex flex-wrap items-start justify-between gap-3 p-4 sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{row.label}</p>
                    <p className="mt-1 break-words text-[11px] leading-5 text-muted">{row.detail}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-forest-soft/30 bg-forest-pale px-3 py-1.5 text-[11px] font-bold tracking-[0.02em] text-forest-deep">
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || !swapIdInput.trim()}
                onClick={() => void issueRgp()}
                className="primary-button flex-1 px-4 py-3 text-[11px]"
              >
                {busy ? "Issuing…" : "Confirm and issue RGP"}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="secondary-button px-4 py-3 text-[11px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
