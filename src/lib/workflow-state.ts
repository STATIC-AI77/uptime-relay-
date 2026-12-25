import type {
  BurnInStatus,
  EscrowBreakdown,
  EscrowPaymentStatus,
  InspectionResult,
  InspectionStatus,
  PartCondition,
} from "../../contract/types";

export interface ActiveWorkflowState {
  crisisId?: string;
  sku?: string;
  partName?: string;
  tier?: 1 | 2 | 3;
  bountyInr?: number;
  lastPingId?: string;
  lenderUnitId?: string;
  partMrpInr?: number;
  swapId?: string;
  swapStatus?: string;
  rgpToken?: string;
  paymentStatus?: EscrowPaymentStatus;
  razorpayPaymentId?: string | null;
  escrowBreakdown?: EscrowBreakdown;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
  inspectionStatus?: InspectionStatus;
  inspectionResult?: InspectionResult | null;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
}

const STORAGE_KEY = "uptime-relay:workflow";

export function readWorkflowState(): ActiveWorkflowState {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ActiveWorkflowState;
  } catch {
    return {};
  }
}

export function patchWorkflowState(patch: Partial<ActiveWorkflowState>): ActiveWorkflowState {
  const next = { ...readWorkflowState(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors.
    }
  }
  return next;
}
