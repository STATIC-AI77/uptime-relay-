import type { EscrowBreakdown, EscrowSwapMode } from "../../contract/types";

export function computeEscrowBreakdown(
  partMrpInr: number,
  swapMode: EscrowSwapMode = "BORROW_REPLACE",
  explicitBountyInr?: number,
): EscrowBreakdown {
  const safeMrp = Math.max(0, Math.round(partMrpInr));
  const bountyInr =
    swapMode === "DIRECT_BUY"
      ? 0
      : typeof explicitBountyInr === "number"
        ? Math.max(0, Math.round(explicitBountyInr))
        : Math.round(safeMrp * 0.15);
  const platformFeeInr = Math.round(safeMrp * 0.02);
  return {
    partMrpInr: safeMrp,
    bountyInr,
    platformFeeInr,
    totalInr: safeMrp + bountyInr + platformFeeInr,
    swapMode,
  };
}

export function formatShortPaymentId(paymentId?: string | null): string {
  if (!paymentId) return "";
  if (paymentId.length <= 16) return paymentId;
  return `${paymentId.slice(0, 10)}…${paymentId.slice(-4)}`;
}

export function formatInr(amount?: number | null): string {
  const safe = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  return `₹${Math.round(safe).toLocaleString("en-IN")}`;
}
