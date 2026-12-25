"use client";

import { useEffect, useState } from "react";
import type {
  BurnInStatus,
  EscrowPaymentStatus,
  InspectionResult,
  InspectionStatus,
  PartCondition,
  RgpVerifyResponse,
} from "../../contract/types";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { QuarantineDeliveryPanel } from "@/components/quarantine-delivery-panel";
import { Field, Panel } from "@/components/ui";
import { apiClient } from "@/lib/api";
import { formatInr } from "@/lib/escrow";
import { readWorkflowState } from "@/lib/workflow-state";

export function RgpVerifier({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RgpVerifyResponse | null>(null);
  const [livePaymentStatus, setLivePaymentStatus] =
    useState<EscrowPaymentStatus | undefined>(undefined);
  const [fallbackState, setFallbackState] = useState<{
    swapId?: string;
    partCondition?: PartCondition;
    provenanceNote?: string | null;
    machineRiskExposureInr?: number;
    inspectionStatus?: InspectionStatus;
    inspectionResult?: InspectionResult | null;
    burnInStatus?: BurnInStatus;
    burnInEndsAt?: string | null;
  }>({});

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readWorkflowState();
      setFallbackState({
        swapId: saved.swapId,
        partCondition: saved.partCondition,
        provenanceNote: saved.provenanceNote,
        machineRiskExposureInr: saved.machineRiskExposureInr,
        inspectionStatus: saved.inspectionStatus,
        inspectionResult: saved.inspectionResult,
        burnInStatus: saved.burnInStatus,
        burnInEndsAt: saved.burnInEndsAt,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .verifyRgp(token)
      .then((res) => {
        if (!active) return;
        setResult(res);
        setLivePaymentStatus(res.paymentStatus ?? res.swap?.paymentStatus);
        setError(null);
        if (res.paymentStatus) {
          apiClient.publish({
            v: 1,
            id: `evt-pay-${Date.now()}`,
            type: "payment.updated",
            at: new Date().toISOString(),
            source: apiClient.isMock ? "mock" : "server",
            payload: {
              swapId: res.swap?.id ?? res.gatePass?.swapId ?? "",
              rgpToken: token,
              paymentStatus: res.paymentStatus,
              razorpayPaymentId: res.razorpayPaymentId ?? null,
              escrowBreakdown: res.escrowBreakdown,
            },
          });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Verification request failed");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <Panel title="Verification result">
        <div className="soft-card animate-pulse px-5 py-7 text-center text-xs text-muted">
          Checking gate pass {token} against UptimeRelay API…
        </div>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel title="Verification result">
        <div className="soft-card border-danger border-2 px-5 py-7 text-center">
          <p className="text-lg font-bold uppercase tracking-[0.12em] text-danger">
            Verification Unavailable
          </p>
          <p className="mt-2 text-xs text-ink-soft">{error}</p>
        </div>
      </Panel>
    );
  }

  const verified = Boolean(result?.verified);
  const gp = result?.gatePass;
  const paymentStatus = livePaymentStatus ?? result?.paymentStatus;
  const razorpayPaymentId = result?.razorpayPaymentId ?? null;
  const breakdown = result?.escrowBreakdown;
  const totalInr = breakdown?.totalInr ?? result?.swap?.escrowInr;
  const activeSwapId = result?.swap?.id ?? gp?.swapId ?? fallbackState.swapId ?? "";
  const matchesFallback =
    !activeSwapId || !fallbackState.swapId || activeSwapId === fallbackState.swapId;
  const partCondition: PartCondition =
    result?.swap?.partCondition ??
    (matchesFallback ? fallbackState.partCondition : undefined) ??
    "NEW_WITH_PAPERS";
  const provenanceNote =
    result?.swap?.provenanceNote !== undefined
      ? result.swap.provenanceNote
      : matchesFallback
        ? fallbackState.provenanceNote
        : null;
  const machineRiskExposureInr =
    result?.swap?.machineRiskExposureInr ??
    (matchesFallback ? fallbackState.machineRiskExposureInr : undefined) ??
    2_500_000;
  const inspectionStatus =
    result?.swap?.inspectionStatus ??
    (matchesFallback ? fallbackState.inspectionStatus : undefined);
  const inspectionResult =
    result?.swap?.inspectionResult !== undefined
      ? result.swap.inspectionResult
      : matchesFallback
        ? fallbackState.inspectionResult
        : null;
  const burnInStatus =
    result?.swap?.burnInStatus ??
    (matchesFallback ? fallbackState.burnInStatus : undefined) ??
    "NONE";
  const burnInEndsAt =
    result?.swap?.burnInEndsAt !== undefined
      ? result.swap.burnInEndsAt
      : matchesFallback
        ? fallbackState.burnInEndsAt
        : null;

  return (
    <Panel title="Verification result">
      <div
        className={`soft-card border-2 px-5 py-7 text-center ${
          verified ? "border-success bg-success-soft/40" : "border-danger"
        }`}
      >
        <p
          className={`text-lg font-bold uppercase tracking-[0.12em] ${
            verified ? "text-success" : "text-danger"
          }`}
        >
          {verified
            ? "VERIFIED — CLEARED FOR MIDC EXIT"
            : "Invalid or Unknown RGP Token"}
        </p>
        {!verified && result?.message ? (
          <p className="mt-2 text-xs text-ink-soft">{result.message}</p>
        ) : null}
        {verified && paymentStatus ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <PaymentStatusBadge status={paymentStatus} paymentId={razorpayPaymentId} />
            {paymentStatus === "CAPTURED" && typeof totalInr === "number" ? (
              <p className="text-sm font-bold text-success">
                Razorpay Escrow Captured: {formatInr(totalInr)}
              </p>
            ) : paymentStatus === "AUTHORIZED" && typeof totalInr === "number" ? (
              <p className="text-xs font-semibold text-amber-800">
                Razorpay Escrow Authorized: {formatInr(totalInr)}
              </p>
            ) : paymentStatus === "SIMULATED" && typeof totalInr === "number" ? (
              <p className="text-xs font-semibold text-slate-700">
                Escrow Locked (Demo Mode): {formatInr(totalInr)}
              </p>
            ) : null}
            {razorpayPaymentId ? (
              <p className="font-mono text-[11px] text-ink-soft">
                Payment ID: {razorpayPaymentId}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {verified && breakdown ? (
        <div className="soft-card mt-5 space-y-2 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="label text-forest-deep">3-Way Settlement Split</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
                paymentStatus === "CAPTURED"
                  ? "bg-success-soft text-success"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {paymentStatus === "CAPTURED" ? "Dispatched" : "Queued"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-soft">
              {breakdown.swapMode === "DIRECT_BUY" ? "Dealer Quoted Price" : "Part MRP → Auto-Restock PO"}
            </span>
            <span className="font-mono font-medium text-ink">{formatInr(breakdown.partMrpInr)}</span>
          </div>
          {breakdown.swapMode !== "DIRECT_BUY" ? (
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">15% Urgency Bounty → Lender</span>
              <span className="font-mono font-medium text-ink">{formatInr(breakdown.bountyInr)}</span>
            </div>
          ) : null}
          <div className="flex items-center justify-between">
            <span className="text-ink-soft">2% Platform Fee → UptimeRelay</span>
            <span className="font-mono font-medium text-ink">{formatInr(breakdown.platformFeeInr)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-edge pt-2 font-semibold text-ink">
            <span>Total Escrow</span>
            <span className="font-mono text-forest-deep">{formatInr(breakdown.totalInr)}</span>
          </div>
        </div>
      ) : null}

      {verified && gp ? (
        <div className="mt-6">
          <Field label="Pass token" value={gp.token ?? token} />
          <Field label="Status" value={gp.status ?? "ACTIVE"} />
          <Field
            label="Part SKU"
            value={gp.sku ?? gp.authorizedItems?.[0]?.sku ?? "—"}
          />
          <Field
            label="Part"
            value={gp.partName ?? gp.authorizedItems?.[0]?.name ?? "—"}
          />
          <Field
            label="Quantity"
            value={gp.quantity ?? gp.authorizedItems?.[0]?.quantity ?? "—"}
          />
          {gp.borrowerGstin ? (
            <Field label="Borrower GSTIN" value={gp.borrowerGstin} />
          ) : null}
          {gp.lenderGstin ? (
            <Field label="Lender GSTIN" value={gp.lenderGstin} />
          ) : null}
          {gp.lenderUnitId ? (
            <Field label="Lender unit" value={gp.lenderUnitId} />
          ) : null}
          {gp.borrowerUnitId ? (
            <Field label="Collecting unit" value={gp.borrowerUnitId} />
          ) : null}
          {gp.issuedAt ? (
            <Field
              label="Issued at"
              value={new Date(gp.issuedAt).toLocaleString()}
            />
          ) : null}
        </div>
      ) : null}

      {verified && activeSwapId ? (
        <div className="mt-6">
          <QuarantineDeliveryPanel
            key={`${activeSwapId}:${partCondition}`}
            swapId={activeSwapId}
            partCondition={partCondition}
            provenanceNote={provenanceNote}
            machineRiskExposureInr={machineRiskExposureInr}
            inspectionStatus={inspectionStatus}
            inspectionResult={inspectionResult}
            burnInStatus={burnInStatus}
            burnInEndsAt={burnInEndsAt}
            paymentStatus={paymentStatus}
            title="Delivery Confirmation & Pre-Install Quarantine"
            onUpdated={(patch) => {
              if (patch.paymentStatus) {
                setLivePaymentStatus(patch.paymentStatus);
              }
            }}
          />
        </div>
      ) : null}
    </Panel>
  );
}
