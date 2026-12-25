"use client";

import Link from "next/link";
import type {
  EscrowBreakdown,
  EscrowPaymentStatus,
  PartCondition,
} from "../../contract/types";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { UsedPartWarningBanner } from "@/components/quarantine-delivery-panel";
import { formatInr } from "@/lib/escrow";

export function EscrowBreakdownCard({
  breakdown,
  paymentStatus,
  compact = false,
}: {
  breakdown: EscrowBreakdown;
  paymentStatus: EscrowPaymentStatus;
  compact?: boolean;
}) {
  const isDirectBuy = breakdown.swapMode === "DIRECT_BUY";
  const isCaptured = paymentStatus === "CAPTURED";
  const isVoided = paymentStatus === "VOIDED_REFUNDED";
  const isHeld = paymentStatus === "AUTHORIZED" || paymentStatus === "SIMULATED";

  return (
    <div className={`soft-card ${compact ? "p-3.5" : "p-4"} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label text-forest-deep">
          {isDirectBuy ? "Escrow Breakdown · Direct Buy" : "Escrow Breakdown · Borrow & Replace"}
        </p>
        <span className="rounded-full border border-edge bg-paper-bright px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
          {isCaptured ? "Settled" : isVoided ? "Voided / ₹0" : isHeld ? "Held in escrow" : "Preview"}
        </span>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-ink-soft">
            {isDirectBuy ? "Dealer Quoted Price" : "Part MRP"}
          </span>
          <span className="font-mono font-medium text-ink">
            {formatInr(breakdown.partMrpInr)}
          </span>
        </div>
        {!isDirectBuy ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-ink-soft">15% Urgency Bounty (to Lending Unit)</span>
            <span className="font-mono font-medium text-ink">
              {formatInr(breakdown.bountyInr)}
            </span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span className="text-ink-soft">2% Platform Fee</span>
          <span className="font-mono font-medium text-ink">
            {formatInr(breakdown.platformFeeInr)}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-edge pt-2">
          <span className="font-semibold text-ink">Total Escrow Lock</span>
          <span className="font-mono text-sm font-bold text-forest-deep">
            {formatInr(breakdown.totalInr)}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-edge/80 bg-paper/80 px-3 py-2.5 text-[11px] leading-5 text-ink-soft">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-forest-deep">
            3-Way Auto-Settlement Split
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
              isCaptured
                ? "bg-success-soft text-success"
                : isVoided
                  ? "bg-danger-soft text-danger"
                  : isHeld
                    ? "bg-amber-50 text-amber-800"
                    : "bg-edge/60 text-muted"
            }`}
          >
            {isCaptured
              ? "Dispatched"
              : isVoided
                ? "Voided / Refunded"
                : isHeld
                  ? "Queued until gate scan"
                  : "On gate scan"}
          </span>
        </div>
        <p className="text-[11px] text-muted">
          Funds stay held in escrow until gate scan, then auto-allocate:{" "}
          {isDirectBuy ? (
            <>
              <strong className="text-ink">100% Quoted Price → Dealer</strong> ({formatInr(breakdown.partMrpInr)}),{" "}
              <strong className="text-ink">2% → UptimeRelay</strong> ({formatInr(breakdown.platformFeeInr)}).
            </>
          ) : (
            <>
              <strong className="text-ink">15% bounty → Lender</strong> ({formatInr(breakdown.bountyInr)}),{" "}
              <strong className="text-ink">100% MRP → Auto-Restock PO</strong> ({formatInr(breakdown.partMrpInr)}),{" "}
              <strong className="text-ink">2% → UptimeRelay</strong> ({formatInr(breakdown.platformFeeInr)}).
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function EscrowCheckoutDrawer({
  open,
  swapId,
  title = "Atomic Swap Escrow Checkout",
  subtitle = "Authorize funds in escrow via Razorpay Test Mode. Money is only held until MIDC gate security scans the QR Returnable Gate Pass.",
  breakdown,
  paymentStatus,
  razorpayPaymentId,
  rgpToken,
  rgpQrUrl,
  paying,
  error,
  fallbackRecommended,
  onLockRazorpay,
  onSimulate,
  onClose,
  partCondition,
  provenanceNote,
  machineRiskExposureInr = 2_500_000,
  onMachineRiskExposureChange,
}: {
  open: boolean;
  swapId?: string | null;
  title?: string;
  subtitle?: string;
  breakdown: EscrowBreakdown;
  paymentStatus: EscrowPaymentStatus;
  razorpayPaymentId: string | null;
  rgpToken: string;
  rgpQrUrl: string;
  paying: boolean;
  error: string | null;
  fallbackRecommended: boolean;
  onLockRazorpay: () => void;
  onSimulate: () => void;
  onClose: () => void;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
  onMachineRiskExposureChange?: (next: number) => void;
}) {
  if (!open) return null;

  const escrowLocked =
    paymentStatus === "AUTHORIZED" ||
    paymentStatus === "CAPTURED" ||
    paymentStatus === "SIMULATED";
  const billingsHref = swapId
    ? `/billings?swapId=${encodeURIComponent(swapId)}`
    : "/billings";

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[1100] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="modal-card max-w-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
          <div className="min-w-0">
            <p className="label text-purple">Razorpay Escrow Workflow</p>
            <h3 className="mt-2 text-xl font-bold tracking-[-0.03em] text-ink">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="secondary-button h-10 w-10 shrink-0 px-0 text-base"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {partCondition === "USED_NO_PAPERS" ? (
            <div className="space-y-2.5">
              <UsedPartWarningBanner provenanceNote={provenanceNote} />
              <div className="rounded-xl border border-amber-400/70 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-950">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-amber-900">
                  Machine Protection Notice
                </p>
                <p className="mt-1 text-[11px] leading-5">
                  Pre-Install Quarantine required at delivery • 48h Limp-Mode Bridge • Razorpay held in 24h Burn-In Escrow (₹0 charged if rejected at gate).
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-300/70 pt-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-900">
                    Machine Damage Exposure
                  </span>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/60 bg-white px-2.5 py-1">
                    <span className="text-[11px] font-bold text-amber-900">₹</span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={machineRiskExposureInr}
                      onChange={(event) => {
                        const val = Number(event.target.value);
                        if (Number.isFinite(val) && val >= 0) {
                          onMachineRiskExposureChange?.(val);
                        }
                      }}
                      className="w-28 border-0 bg-transparent p-0 font-mono text-xs font-bold text-ink focus:ring-0"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {paymentStatus !== "PENDING" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge bg-paper px-3.5 py-2.5">
              <span className="text-xs font-medium text-ink-soft">Escrow status</span>
              <PaymentStatusBadge status={paymentStatus} paymentId={razorpayPaymentId} />
            </div>
          ) : null}

          <EscrowBreakdownCard breakdown={breakdown} paymentStatus={paymentStatus} />

          {escrowLocked && rgpToken ? (
            <div className="soft-card border-success/50 flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="label text-success">Gate Pass Ready</p>
                <p className="font-mono text-sm font-bold text-ink">{rgpToken}</p>
                <p className="text-[11px] text-muted">
                  Escrow is locked. Open the QR pass or trigger the Gate Security scan screen to capture funds live.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/rgp/${encodeURIComponent(rgpToken)}`}
                    className="secondary-button px-3 py-1.5 text-[10px]"
                  >
                    View QR Gate Pass →
                  </Link>
                  <Link
                    href={`/rgp/verify/${encodeURIComponent(rgpToken)}`}
                    className="primary-button px-3 py-1.5 text-[10px]"
                  >
                    Open Gate Scanner →
                  </Link>
                </div>
              </div>
              {rgpQrUrl ? (
                <div className="scan-card shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={rgpQrUrl}
                    alt={`QR code for ${rgpToken}`}
                    className="h-24 w-24 rounded-lg"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p className="soft-card border-danger p-3 text-xs text-danger">{error}</p>
          ) : null}
        </div>

        <div className="mt-6 space-y-2.5">
          <div className="flex flex-wrap gap-3">
            {escrowLocked ? (
              <Link
                href={billingsHref}
                onClick={onClose}
                className="primary-button flex-1 px-4 py-3 text-[11px]"
              >
                View Invoice in Billings →
              </Link>
            ) : (
              <button
                type="button"
                disabled={paying}
                onClick={onLockRazorpay}
                className="primary-button flex-1 px-4 py-3 text-[11px]"
              >
                {paying
                  ? "Opening Escrow Checkout…"
                  : `Lock ${formatInr(breakdown.totalInr)} Escrow via Razorpay`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="secondary-button px-4 py-3 text-[11px]"
            >
              Close
            </button>
          </div>
          {!escrowLocked ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={paying}
                onClick={onSimulate}
                className={`text-[11px] underline underline-offset-4 transition ${
                  fallbackRecommended
                    ? "font-semibold text-amber-800 hover:text-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                Simulate Escrow (Offline Fallback)
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
