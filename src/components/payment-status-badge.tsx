"use client";

import type { EscrowPaymentStatus } from "../../contract/types";
import { formatShortPaymentId } from "@/lib/escrow";

export function PaymentStatusBadge({
  status,
  paymentId,
  className = "",
}: {
  status?: EscrowPaymentStatus | null;
  paymentId?: string | null;
  className?: string;
}) {
  if (!status || status === "PENDING") return null;

  const shortId = formatShortPaymentId(paymentId);

  if (status === "CAPTURED") {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border border-success/50 bg-success-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-success ${className}`}
      >
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
        <span>Escrow Settled (Razorpay Captured)</span>
        {shortId ? (
          <span className="font-mono normal-case tracking-normal opacity-80">
            {shortId}
          </span>
        ) : null}
      </span>
    );
  }

  if (status === "AUTHORIZED") {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-800 ${className}`}
      >
        <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-600" />
        <span>Escrow Held (Razorpay Authorized)</span>
        {shortId ? (
          <span className="font-mono normal-case tracking-normal opacity-80">
            {shortId}
          </span>
        ) : null}
      </span>
    );
  }

  if (status === "VOIDED_REFUNDED") {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border border-danger/50 bg-danger-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-danger ${className}`}
      >
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />
        <span>Escrow Voided (Refunded)</span>
        {shortId ? (
          <span className="font-mono normal-case tracking-normal opacity-80">
            {shortId}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border border-slate-400/50 bg-slate-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-700 ${className}`}
    >
      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
      <span>Escrow Locked (Demo Mode)</span>
      {shortId ? (
        <span className="font-mono normal-case tracking-normal opacity-80">
          {shortId}
        </span>
      ) : null}
    </span>
  );
}
