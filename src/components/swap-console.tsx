"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type {
  EscrowBreakdown,
  EscrowSwapMode,
  MarketplaceSwap,
  SwapLifecycleStatus,
  VerifyPaymentResponse,
} from "../../contract/types";
import {
  EscrowBreakdownCard,
  EscrowCheckoutDrawer,
} from "@/components/escrow-checkout-drawer";
import { useOrg } from "@/components/org-provider";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { computeEscrowBreakdown } from "@/lib/escrow";
import { useEscrowCheckout } from "@/lib/use-escrow-checkout";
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
  swapMode: propSwapMode = "BORROW_REPLACE",
  onSwapChange,
  onRgpIssued,
}: {
  crisisId?: string;
  pingId?: string;
  lenderUnitId?: string;
  sku?: string;
  partMrpInr?: number;
  tier?: 1 | 2 | 3;
  swapMode?: EscrowSwapMode;
  onSwapChange?: (swap: MarketplaceSwap) => void;
  onRgpIssued?: (token: string) => void;
}) {
  const { notify } = useToast();
  const { unitId } = useOrg();
  const [swap, setSwap] = useState<MarketplaceSwap | null>(null);
  const [swapIdInput, setSwapIdInput] = useState("");
  const [nextStatus, setNextStatus] = useState<SwapLifecycleStatus>("ESCROW_LOCKED");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const handleSwapVerified = useCallback(
    (res: VerifyPaymentResponse) => {
      setSwap(res.swap);
      setSwapIdInput(res.swap.id);
      onSwapChange?.(res.swap);
    },
    [onSwapChange],
  );

  const escrow = useEscrowCheckout({
    notify,
    onSwapVerified: handleSwapVerified,
    onRgpIssued,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readWorkflowState();
      if (saved.swapId) {
        setSwapIdInput(saved.swapId);
        escrow.setSwapId(saved.swapId);
      }
      if (saved.rgpToken) escrow.setRgpToken(saved.rgpToken);
      if (saved.paymentStatus) escrow.setPaymentStatus(saved.paymentStatus);
      if (saved.razorpayPaymentId) escrow.setRazorpayPaymentId(saved.razorpayPaymentId);
      if (saved.escrowBreakdown) escrow.setServerBreakdown(saved.escrowBreakdown);
    }, 0);
    return () => window.clearTimeout(timer);
    // Hydrate once on mount from session storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const breakdown = useMemo<EscrowBreakdown>(() => {
    if (escrow.serverBreakdown) return escrow.serverBreakdown;
    if (swap?.escrowBreakdown) return swap.escrowBreakdown;
    return computeEscrowBreakdown(
      swap?.partMrpInr ?? propPartMrpInr,
      propSwapMode,
      swap?.bountyInr,
    );
  }, [
    escrow.serverBreakdown,
    propPartMrpInr,
    propSwapMode,
    swap?.bountyInr,
    swap?.escrowBreakdown,
    swap?.partMrpInr,
  ]);

  const currentStatus =
    escrow.paymentStatus === "CAPTURED"
      ? "COMPLETED"
      : ((swap?.status as SwapLifecycleStatus | undefined) ?? "CONFIRMED");
  const stepIndex = Math.max(0, PIPELINE_STEPS.indexOf(currentStatus));
  const combinedError = escrow.error ?? actionError;

  async function ensureActiveSwapId(): Promise<string | null> {
    const existing = swap?.id ?? swapIdInput.trim();
    if (existing) return existing;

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
      return null;
    }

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
    escrow.resetFromSwap(res.swap);
    patchWorkflowState({ swapId: res.swap.id, swapStatus: res.swap.status });
    onSwapChange?.(res.swap);
    return res.swap.id;
  }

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
    setActionError(null);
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
      escrow.resetFromSwap(res.swap);
      patchWorkflowState({
        swapId: res.swap.id,
        swapStatus: res.swap.status,
        paymentStatus: res.swap.paymentStatus ?? "PENDING",
      });
      onSwapChange?.(res.swap);
      setOpen(true);
      notify(`Swap ${res.swap.id} created (${res.swap.status})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create swap.";
      setActionError(msg);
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
    setActionError(null);
    try {
      const res = await apiClient.transitionSwap(activeId, { nextStatus: targetStatus });
      setSwap(res.swap);
      setSwapIdInput(res.swap.id);
      escrow.setSwapId(res.swap.id);
      patchWorkflowState({ swapId: res.swap.id, swapStatus: res.swap.status });
      onSwapChange?.(res.swap);
      notify(`Swap ${res.swap.id} transitioned to ${res.swap.status}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transition rejected by backend.";
      setActionError(msg);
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
    setActionError(null);
    try {
      const res = await apiClient.generateRgp(activeId);
      const token = res.gatePass.token;
      escrow.setRgpToken(token);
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
      setActionError(msg);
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
          <div className="flex flex-wrap items-center gap-2">
            <PaymentStatusBadge
              status={escrow.paymentStatus}
              paymentId={escrow.razorpayPaymentId}
            />
            <span className="chip purple-badge max-w-full break-all whitespace-normal sm:whitespace-nowrap">
              {swap
                ? `${swap.id} · ${currentStatus}`
                : swapIdInput
                  ? `Active: ${swapIdInput}`
                  : "Ready"}
            </span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
          {PIPELINE_STEPS.map((step, index) => (
            <div key={step} className="flex items-center gap-1.5 sm:gap-2">
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] sm:px-3 sm:py-1.5 sm:text-[9px] sm:tracking-[0.12em] ${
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
                <span className="hidden text-muted/60 sm:inline">→</span>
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

      <EscrowBreakdownCard
        breakdown={breakdown}
        paymentStatus={escrow.paymentStatus}
        compact
      />

      {escrow.escrowLocked && escrow.rgpToken ? (
        <div className="soft-card border-success/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="label text-success">QR Returnable Gate Pass Unlocked</p>
              <p className="font-mono text-sm font-bold text-ink">{escrow.rgpToken}</p>
              <PaymentStatusBadge
                status={escrow.paymentStatus}
                paymentId={escrow.razorpayPaymentId}
              />
              <p className="text-[11px] leading-5 text-muted">
                {escrow.paymentStatus === "CAPTURED"
                  ? "Gate scan verified! Escrow has settled and the 3-way split is dispatched."
                  : `Show this QR at MIDC gate security. Scanning /rgp/verify/${escrow.rgpToken} captures the escrow hold live.`}
              </p>
              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
                <Link
                  href={
                    swap?.id || swapIdInput.trim()
                      ? `/billings?swapId=${encodeURIComponent(swap?.id ?? swapIdInput.trim())}`
                      : "/billings"
                  }
                  className="secondary-button w-full px-3.5 py-2.5 text-[10px] sm:w-auto sm:py-2"
                >
                  View Invoice in Billings →
                </Link>
                <Link
                  href={`/rgp/${encodeURIComponent(escrow.rgpToken)}`}
                  className="secondary-button w-full px-3.5 py-2.5 text-[10px] sm:w-auto sm:py-2"
                >
                  Open Gate Pass →
                </Link>
                <Link
                  href={`/rgp/verify/${encodeURIComponent(escrow.rgpToken)}`}
                  className="primary-button w-full px-3.5 py-2.5 text-[10px] sm:w-auto sm:py-2"
                >
                  Scan at Gate (Verify) →
                </Link>
              </div>
            </div>
            {escrow.rgpQrUrl ? (
              <div className="scan-card mx-auto shrink-0 sm:mx-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={escrow.rgpQrUrl}
                  alt={`QR code for ${escrow.rgpToken}`}
                  className="h-28 w-28 rounded-lg"
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {combinedError ? (
        <p className="soft-card border-danger p-3 text-xs text-danger">{combinedError}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <input
          value={swapIdInput}
          onChange={(event) => {
            setSwapIdInput(event.target.value);
            escrow.setSwapId(event.target.value.trim());
          }}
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
          className="secondary-button w-full px-4 py-2.5 text-[10px] sm:w-auto sm:py-2"
        >
          {busy ? "Updating…" : "Transition status"}
        </button>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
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
          Open Escrow Drawer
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
          href={`/rgp/${encodeURIComponent(escrow.rgpToken || "RGP-DEMO-7F3A")}`}
          className="ghost-button w-full px-4 py-2.5 text-[11px] sm:w-auto"
        >
          {escrow.rgpToken ? `Open RGP ${escrow.rgpToken} →` : "Open QR gate pass →"}
        </Link>
      </div>

      <EscrowCheckoutDrawer
        open={open}
        swapId={swap?.id ?? swapIdInput.trim()}
        breakdown={breakdown}
        paymentStatus={escrow.paymentStatus}
        razorpayPaymentId={escrow.razorpayPaymentId}
        rgpToken={escrow.rgpToken}
        rgpQrUrl={escrow.rgpQrUrl}
        paying={escrow.paying}
        error={escrow.error}
        fallbackRecommended={escrow.fallbackRecommended}
        onLockRazorpay={() => void escrow.lockEscrowViaRazorpay(ensureActiveSwapId)}
        onSimulate={() => void escrow.simulateEscrow(ensureActiveSwapId)}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
