"use client";

import { useRef, useState } from "react";
import type {
  BurnInStatus,
  EscrowPaymentStatus,
  InspectionResult,
  InspectionStatus,
  MarketplaceSwap,
  PartCondition,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { formatInr } from "@/lib/escrow";
import { patchWorkflowState } from "@/lib/workflow-state";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

export function UsedPartWarningBanner({
  provenanceNote,
  compact = false,
}: {
  provenanceNote?: string | null;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-amber-500/70 bg-amber-50 ${
        compact ? "px-3 py-2" : "px-3.5 py-2.5"
      } text-amber-950`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-600/60 bg-amber-200/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-amber-950">
          ⚠️ USED PART · NO OEM PAPERS
        </span>
        {provenanceNote ? (
          <span className="text-[11px] font-medium text-amber-900">
            Seller origin: &ldquo;{provenanceNote}&rdquo;
          </span>
        ) : (
          <span className="text-[11px] text-amber-900/80">
            No OEM box or GST provenance certificate provided.
          </span>
        )}
      </div>
    </div>
  );
}

export interface QuarantinePanelUpdate {
  swap?: MarketplaceSwap;
  paymentStatus?: EscrowPaymentStatus;
  inspectionStatus?: InspectionStatus;
  inspectionResult?: InspectionResult | null;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
  backupUnit?: { id: string; name: string; etaMinutes: number };
  trustPenaltyApplied?: number;
}

export function QuarantineDeliveryPanel({
  swapId,
  partCondition = "NEW_WITH_PAPERS",
  provenanceNote,
  machineRiskExposureInr = 2_500_000,
  inspectionStatus,
  inspectionResult,
  burnInStatus = "NONE",
  burnInEndsAt,
  paymentStatus,
  onUpdated,
  title = "Delivery Confirmation & OTP",
}: {
  swapId: string;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
  inspectionStatus?: InspectionStatus;
  inspectionResult?: InspectionResult | null;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
  paymentStatus?: EscrowPaymentStatus;
  onUpdated?: (patch: QuarantinePanelUpdate) => void;
  title?: string;
}) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [imageBase64, setImageBase64] = useState<string>("");
  const [smoothSpin, setSmoothSpin] = useState(false);
  const [dimensionsMatch, setDimensionsMatch] = useState(false);
  const [sealsIntact, setSealsIntact] = useState(false);
  const [liabilitySignedBy, setLiabilitySignedBy] = useState(
    "Rajesh Deshmukh (Maintenance Head)",
  );
  const [authorizeDerated, setAuthorizeDerated] = useState(false);

  const [otp, setOtp] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [confirmingOtp, setConfirmingOtp] = useState(false);
  const [resolvingBurnIn, setResolvingBurnIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);

  const [localInspectionStatus, setLocalInspectionStatus] =
    useState<InspectionStatus | undefined>(undefined);
  const [localInspectionResult, setLocalInspectionResult] =
    useState<InspectionResult | null | undefined>(undefined);
  const [localBurnInStatus, setLocalBurnInStatus] =
    useState<BurnInStatus | undefined>(undefined);
  const [localBurnInEndsAt, setLocalBurnInEndsAt] =
    useState<string | null | undefined>(undefined);
  const [localPaymentStatus, setLocalPaymentStatus] =
    useState<EscrowPaymentStatus | undefined>(undefined);
  const [rejectBanner, setRejectBanner] = useState<{
    trustPenaltyApplied: number;
    backupUnit?: { id: string; name: string; etaMinutes: number };
  } | null>(null);

  const isUsed = partCondition === "USED_NO_PAPERS";
  const effectiveInspectionStatus: InspectionStatus =
    localInspectionStatus ??
    inspectionStatus ??
    (isUsed ? "PENDING_QUARANTINE" : "NOT_REQUIRED");
  const effectiveInspectionResult =
    localInspectionResult !== undefined
      ? localInspectionResult
      : (inspectionResult ?? null);
  const effectiveBurnInStatus: BurnInStatus = localBurnInStatus ?? burnInStatus;
  const effectiveBurnInEndsAt =
    localBurnInEndsAt !== undefined ? localBurnInEndsAt : (burnInEndsAt ?? null);
  const effectivePaymentStatus = localPaymentStatus ?? paymentStatus;

  const isQuarantineLocked =
    isUsed && effectiveInspectionStatus === "PENDING_QUARANTINE";
  const isRejected =
    effectiveInspectionStatus === "REJECTED_UNSAFE" ||
    effectivePaymentStatus === "VOIDED_REFUNDED" ||
    Boolean(rejectBanner);
  const isOtpDisabled =
    !swapId.trim() || isQuarantineLocked || isRejected || confirmingOtp;

  async function handleInspectArrival() {
    if (!swapId.trim()) {
      notify("Create or select an active Swap ID first.", "error");
      return;
    }
    if (!authorizeDerated) {
      setLocalError("Please check the 48h derated bridge authorization box.");
      notify("Authorize 48h derated bridge operation first.", "error");
      return;
    }
    setInspecting(true);
    setLocalError(null);
    try {
      const res = await apiClient.inspectArrival(swapId, {
        imageBase64: imageBase64 || undefined,
        checklist: {
          smoothSpin,
          dimensionsMatch,
          sealsIntact,
        },
        machineRiskExposureInr,
        liabilitySignedBy:
          liabilitySignedBy.trim() || "Rajesh Deshmukh (Maintenance Head)",
      });
      const nextStatus: InspectionStatus =
        res.swap.inspectionStatus ??
        (res.otpUnlocked ? "PASSED_BRIDGE" : "REJECTED_UNSAFE");
      setLocalInspectionStatus(nextStatus);
      setLocalInspectionResult(res.inspectionResult);
      patchWorkflowState({
        swapId: res.swap.id,
        inspectionStatus: nextStatus,
        inspectionResult: res.inspectionResult,
        machineRiskExposureInr,
        partCondition: "USED_NO_PAPERS",
      });
      onUpdated?.({
        swap: res.swap,
        inspectionStatus: nextStatus,
        inspectionResult: res.inspectionResult,
      });
      if (res.otpUnlocked) {
        notify(
          `Inspection passed (${res.inspectionResult.visualScore}/100 · ${res.inspectionResult.verdict}). Delivery OTP unlocked!`,
        );
      } else {
        notify(
          `Inspection flagged unsafe (${res.inspectionResult.verdict}). OTP stays locked.`,
          "error",
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Pre-install inspection failed.";
      setLocalError(msg);
      notify(msg, "error");
    } finally {
      setInspecting(false);
    }
  }

  async function handleRejectUnsafe() {
    if (!swapId.trim()) {
      notify("Create or select an active Swap ID first.", "error");
      return;
    }
    setRejecting(true);
    setLocalError(null);
    try {
      const res = await apiClient.rejectUnsafeSwap(swapId, {
        reason:
          "Failed 60-second pre-install quarantine inspection (potential machine damage risk).",
        autoPingBackup: true,
      });
      setLocalInspectionStatus("REJECTED_UNSAFE");
      setLocalPaymentStatus("VOIDED_REFUNDED");
      setLocalBurnInStatus("FAILED_VOIDED");
      setRejectBanner({
        trustPenaltyApplied: res.trustPenaltyApplied,
        backupUnit: res.backupUnit,
      });
      patchWorkflowState({
        swapId: res.swap.id,
        swapStatus: res.swap.status,
        paymentStatus: "VOIDED_REFUNDED",
        inspectionStatus: "REJECTED_UNSAFE",
        burnInStatus: "FAILED_VOIDED",
      });
      onUpdated?.({
        swap: res.swap,
        paymentStatus: "VOIDED_REFUNDED",
        inspectionStatus: "REJECTED_UNSAFE",
        burnInStatus: "FAILED_VOIDED",
        backupUnit: res.backupUnit,
        trustPenaltyApplied: res.trustPenaltyApplied,
      });
      notify(
        `Escrow voided (₹0 charged). Seller trust -${res.trustPenaltyApplied}. Backup ping triggered.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to reject unsafe part.";
      setLocalError(msg);
      notify(msg, "error");
    } finally {
      setRejecting(false);
    }
  }

  async function handleConfirmOtp() {
    const cleaned = otp.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setLocalError("Enter a valid 6-digit Delivery OTP.");
      notify("Enter a valid 6-digit Delivery OTP.", "error");
      return;
    }
    if (!swapId.trim()) {
      notify("Create or select an active Swap ID first.", "error");
      return;
    }
    setConfirmingOtp(true);
    setLocalError(null);
    setOtpMessage(null);
    try {
      const res = await apiClient.confirmDelivery(swapId, { otp: cleaned });
      const nextBurnIn: BurnInStatus =
        res.burnInStatus ??
        res.swap.burnInStatus ??
        (isUsed ? "HOLD_24H_ACTIVE" : "NONE");
      const nextBurnInEndsAt =
        res.burnInEndsAt ?? res.swap.burnInEndsAt ?? null;
      const nextPayment: EscrowPaymentStatus =
        res.paymentStatus ??
        res.swap.paymentStatus ??
        (isUsed ? "AUTHORIZED" : "CAPTURED");

      setLocalBurnInStatus(nextBurnIn);
      setLocalBurnInEndsAt(nextBurnInEndsAt);
      setLocalPaymentStatus(nextPayment);
      setOtpMessage(
        res.message ??
          (nextBurnIn === "HOLD_24H_ACTIVE"
            ? "Delivery confirmed. 48-Hour Limp-Mode Bridge active & escrow held in 24h Burn-In."
            : "Delivery OTP verified. Escrow captured and released."),
      );
      patchWorkflowState({
        swapId: res.swap.id,
        swapStatus: res.swap.status,
        paymentStatus: nextPayment,
        burnInStatus: nextBurnIn,
        burnInEndsAt: nextBurnInEndsAt,
      });
      onUpdated?.({
        swap: res.swap,
        paymentStatus: nextPayment,
        burnInStatus: nextBurnIn,
        burnInEndsAt: nextBurnInEndsAt,
      });
      notify(
        nextBurnIn === "HOLD_24H_ACTIVE"
          ? "48h Limp-Mode Bridge Active — 24h Burn-In Escrow Hold engaged."
          : "Delivery OTP verified — Escrow captured!",
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Delivery OTP verification failed.";
      setLocalError(msg);
      notify(msg, "error");
    } finally {
      setConfirmingOtp(false);
    }
  }

  async function handleResolveBurnIn(outcome: "SAFE_RELEASE" | "EARLY_FAILURE") {
    if (!swapId.trim()) return;
    setResolvingBurnIn(true);
    setLocalError(null);
    try {
      const note =
        outcome === "SAFE_RELEASE"
          ? "24h derated bridge run completed cleanly; temperature & vibration nominal."
          : "Early part failure reported during 24h burn-in; escrow voided to protect machine.";
      const res = await apiClient.resolveBurnIn(swapId, { outcome, note });
      setLocalPaymentStatus(res.paymentStatus);
      setLocalBurnInStatus(res.burnInStatus);
      patchWorkflowState({
        swapId: res.swap.id,
        swapStatus: res.swap.status,
        paymentStatus: res.paymentStatus,
        burnInStatus: res.burnInStatus,
      });
      onUpdated?.({
        swap: res.swap,
        paymentStatus: res.paymentStatus,
        burnInStatus: res.burnInStatus,
      });
      notify(
        outcome === "SAFE_RELEASE"
          ? "24h safe run verified — Razorpay escrow CAPTURED / RELEASED!"
          : "Early failure reported — Escrow VOIDED & seller penalized!",
        outcome === "SAFE_RELEASE" ? "info" : "error",
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to resolve 24h burn-in.";
      setLocalError(msg);
      notify(msg, "error");
    } finally {
      setResolvingBurnIn(false);
    }
  }

  const advisory = effectiveInspectionResult?.deratingAdvisory ?? {
    maxLoadPercent: 70,
    checkTempEveryHrs: 4,
    mandatorySwapOutHrs: 48,
    note: "Run under derated bridge operation until new OEM part arrives.",
  };

  return (
    <div className="soft-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge pb-3">
        <div>
          <p className="label text-forest-deep">{title}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {isUsed
              ? `Used part without OEM papers · Machine damage exposure ${formatInr(machineRiskExposureInr)}`
              : "Verify 6-digit Delivery OTP upon physical handover."}
          </p>
        </div>
        {isUsed ? (
          <span className="inline-flex items-center rounded-full border border-amber-500/60 bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-amber-950">
            ⚠️ USED · NO PAPERS
          </span>
        ) : null}
      </div>

      {isUsed ? <UsedPartWarningBanner provenanceNote={provenanceNote} compact /> : null}

      {/* Rejected Banner */}
      {isRejected && effectiveBurnInStatus !== "FAILED_VOIDED" ? (
        <div className="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3 text-xs font-semibold text-danger">
          Escrow Voided (₹0 Charged) • Seller Trust -
          {rejectBanner?.trustPenaltyApplied ?? 8} • Auto-Pinging Backup #2
          {rejectBanner?.backupUnit
            ? ` (${rejectBanner.backupUnit.name} · ~${rejectBanner.backupUnit.etaMinutes} min ETA)`
            : ""}
        </div>
      ) : null}

      {/* Pre-Install Quarantine Gate */}
      {isQuarantineLocked ? (
        <div className="space-y-4 rounded-xl border-2 border-amber-500/80 bg-amber-50/85 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-950">
              🔒 QUARANTINE GATE: Inspect Used Part Before Unlocking Delivery OTP
            </p>
            <span className="rounded-full border border-amber-600/50 bg-white px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-amber-900">
              60-Sec Check
            </span>
          </div>

          {/* 1. Optional photo upload */}
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  setImageBase64(await readAsDataUrl(file));
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : "Failed to read photo.",
                    "error",
                  );
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="secondary-button w-full border-amber-400 bg-white px-3 py-2.5 text-[11px] text-amber-950 hover:bg-amber-100/60"
            >
              {imageBase64
                ? "✓ Arrival Photo Attached (Click to Replace)"
                : "Upload Arrival Part Photo for Vision AI Defect Check"}
            </button>
            {imageBase64 ? (
              <div className="mt-2 overflow-hidden rounded-lg border border-amber-300 bg-white p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageBase64}
                  alt="Arrival inspection"
                  className="h-24 w-full rounded object-cover"
                />
              </div>
            ) : null}
          </div>

          {/* 2. 3 quick safety checkboxes */}
          <div className="space-y-2 rounded-lg border border-amber-300/80 bg-white/90 p-3 text-xs text-ink">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={smoothSpin}
                onChange={(event) => setSmoothSpin(event.target.checked)}
                className="h-4 w-4"
              />
              <span>Smooth hand-spin / zero abnormal shaft play</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={dimensionsMatch}
                onChange={(event) => setDimensionsMatch(event.target.checked)}
                className="h-4 w-4"
              />
              <span>Micrometer dimensions &amp; mounting match</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={sealsIntact}
                onChange={(event) => setSealsIntact(event.target.checked)}
                className="h-4 w-4"
              />
              <span>Seals / housing free of cracks or heat damage</span>
            </label>
          </div>

          {/* 3. Maintenance Head Sign-Off */}
          <div className="space-y-2.5">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-900">
                Maintenance Head Sign-Off
              </span>
              <input
                type="text"
                value={liabilitySignedBy}
                onChange={(event) => setLiabilitySignedBy(event.target.value)}
                className="control mt-1 w-full border-amber-300 bg-white px-3 py-2 text-xs text-ink"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-amber-950">
              <input
                type="checkbox"
                checked={authorizeDerated}
                onChange={(event) => setAuthorizeDerated(event.target.checked)}
                className="h-4 w-4"
              />
              <span>I authorize 48h derated bridge operation</span>
            </label>
          </div>

          {/* 4. Action Buttons */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={inspecting || rejecting}
              onClick={() => void handleInspectArrival()}
              className="primary-button w-full px-3 py-2.5 text-[11px]"
            >
              {inspecting
                ? "Running AI Inspection…"
                : "Run AI Inspection & Unlock OTP"}
            </button>
            <button
              type="button"
              disabled={inspecting || rejecting}
              onClick={() => void handleRejectUnsafe()}
              className="inline-flex w-full items-center justify-center rounded-lg border border-danger bg-danger px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-danger/90 disabled:opacity-55"
            >
              {rejecting
                ? "Voiding Escrow…"
                : "Reject Unsafe Part (Void Escrow & Ping Backup #2)"}
            </button>
          </div>
        </div>
      ) : null}

      {/* AI Inspection Result Card */}
      {effectiveInspectionResult ? (
        <div
          className={`rounded-xl border p-3.5 text-xs ${
            effectiveInspectionResult.verdict === "REJECT_UNSAFE"
              ? "border-danger/60 bg-danger-soft/70 text-danger"
              : "border-success/50 bg-success-soft/60 text-ink"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${
                effectiveInspectionResult.verdict === "REJECT_UNSAFE"
                  ? "border-danger bg-white text-danger"
                  : "border-amber-500/70 bg-amber-100 text-amber-950"
              }`}
            >
              Vision Score: {effectiveInspectionResult.visualScore}/100 ·{" "}
              {effectiveInspectionResult.verdict}
            </span>
            <span className="font-mono text-[10px] text-muted">
              Cert: {effectiveInspectionResult.provenanceCertId}
            </span>
          </div>
          {effectiveInspectionResult.findings.length > 0 ? (
            <ul className="mt-2.5 space-y-1 text-[11px] leading-5 text-ink-soft">
              {effectiveInspectionResult.findings.map((finding) => (
                <li key={finding}>• {finding}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* 6-digit Delivery OTP Box */}
      <div className="space-y-2 rounded-xl border border-edge bg-paper p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`otp-input-${swapId || "active"}`}
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft"
          >
            6-Digit Delivery OTP
          </label>
          {isQuarantineLocked ? (
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-amber-800">
              🔒 Locked until inspected
            </span>
          ) : effectiveBurnInStatus === "HOLD_24H_ACTIVE" ||
            effectiveBurnInStatus === "RELEASED_SAFE" ||
            otpMessage ? (
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-success">
              ✓ OTP Verified
            </span>
          ) : (
            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-success">
              Unlocked · Ready
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={`otp-input-${swapId || "active"}`}
            type="text"
            inputMode="numeric"
            maxLength={6}
            disabled={isOtpDisabled}
            value={otp}
            onChange={(event) =>
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder={
              isQuarantineLocked
                ? "Inspect part to unlock"
                : "Enter 6-digit OTP (e.g. 482910)"
            }
            className="control flex-1 px-3 py-2 font-mono text-sm tracking-[0.18em] disabled:bg-edge/30 disabled:text-muted"
          />
          <button
            type="button"
            disabled={isOtpDisabled}
            onClick={() => void handleConfirmOtp()}
            className="primary-button shrink-0 px-4 py-2.5 text-[11px] disabled:opacity-45"
          >
            {confirmingOtp ? "Verifying OTP…" : "Confirm Delivery OTP"}
          </button>
        </div>
        {otpMessage ? (
          <p className="text-[11px] font-medium text-success">{otpMessage}</p>
        ) : null}
      </div>

      {localError ? (
        <p className="rounded-lg border border-danger/50 bg-danger-soft px-3 py-2 text-xs text-danger">
          {localError}
        </p>
      ) : null}

      {/* Post-OTP 48-Hour Limp-Mode Bridge & 24h Burn-In Card */}
      {isUsed &&
      (effectiveBurnInStatus === "HOLD_24H_ACTIVE" ||
        effectiveBurnInStatus === "RELEASED_SAFE" ||
        effectiveBurnInStatus === "FAILED_VOIDED") ? (
        <div
          className={`space-y-3 rounded-xl border-2 p-4 ${
            effectiveBurnInStatus === "RELEASED_SAFE"
              ? "border-success/70 bg-success-soft/60"
              : effectiveBurnInStatus === "FAILED_VOIDED"
                ? "border-danger/70 bg-danger-soft/70"
                : "border-amber-500/80 bg-gradient-to-b from-amber-50 to-white"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-ink">
                48-Hour Limp-Mode Bridge Active
              </p>
              {effectiveBurnInEndsAt && effectiveBurnInStatus === "HOLD_24H_ACTIVE" ? (
                <p className="text-[10px] text-muted">
                  24h Burn-In window ends:{" "}
                  {new Date(effectiveBurnInEndsAt).toLocaleString()}
                </p>
              ) : null}
            </div>
            {effectiveBurnInStatus === "RELEASED_SAFE" ? (
              <span className="inline-flex items-center rounded-full border border-success bg-success px-3 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                CAPTURED / RELEASED
              </span>
            ) : effectiveBurnInStatus === "FAILED_VOIDED" ? (
              <span className="inline-flex items-center rounded-full border border-danger bg-danger px-3 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                ESCROW VOIDED · SELLER PENALIZED
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-amber-500/70 bg-amber-100 px-3 py-1 text-[10px] font-bold text-amber-950">
                🛡️ 24h Burn-In Escrow Hold Active (Razorpay Authorized — Not Yet Captured)
              </span>
            )}
          </div>

          <div className="rounded-lg border border-edge bg-white/90 px-3 py-2 text-[11px] text-ink-soft">
            <span className="font-semibold text-ink">
              Operating Derating Advisory:
            </span>{" "}
            Max {advisory.maxLoadPercent}% Load/RPM • Check Temp Every{" "}
            {advisory.checkTempEveryHrs}h • New OEM Replacement Auto-Ordered (
            {advisory.mandatorySwapOutHrs}h)
          </div>

          <div className="rounded-lg border border-edge bg-white/90 px-3 py-2 text-[11px] text-ink-soft">
            <span className="font-semibold text-ink">
              Digital Provenance &amp; Liability Record:
            </span>{" "}
            <span className="font-mono">
              Cert ID: {effectiveInspectionResult?.provenanceCertId ?? "UR-PROV-BRIDGE"}
            </span>{" "}
            • Signed by{" "}
            {effectiveInspectionResult?.liabilitySignedBy ?? liabilitySignedBy} •
            Seller Origin: {provenanceNote || "Unverified used stock"}
          </div>

          {effectiveBurnInStatus === "HOLD_24H_ACTIVE" ? (
            <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
              <button
                type="button"
                disabled={resolvingBurnIn}
                onClick={() => void handleResolveBurnIn("SAFE_RELEASE")}
                className="inline-flex w-full items-center justify-center rounded-lg border border-success bg-success px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-success/90 disabled:opacity-55"
              >
                {resolvingBurnIn
                  ? "Processing…"
                  : "Simulate 24h Safe Run -> Capture & Release Escrow"}
              </button>
              <button
                type="button"
                disabled={resolvingBurnIn}
                onClick={() => void handleResolveBurnIn("EARLY_FAILURE")}
                className="inline-flex w-full items-center justify-center rounded-lg border-2 border-danger bg-white px-3 py-2.5 text-[11px] font-semibold text-danger transition hover:bg-danger-soft disabled:opacity-55"
              >
                {resolvingBurnIn
                  ? "Processing…"
                  : "Report Early Part Failure -> Void Escrow"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
