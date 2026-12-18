"use client";

import { useState } from "react";
import Link from "next/link";
import { SWAP_STEPS, type SwapStep } from "@/lib/demo-data";

export function SwapConsole() {
  const [stepIndex, setStepIndex] = useState(2);
  const [open, setOpen] = useState(false);

  function trigger() {
    setOpen(true);
    setStepIndex(3);
    const timers = [4, 5].map((index, offset) =>
      window.setTimeout(() => setStepIndex(index), (offset + 1) * 900),
    );
    timers.forEach((timer) => void timer);
  }

  return (
    <div className="space-y-5">
      <div className="soft-card p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="label">Swap state</p>
          <span className="chip purple-badge">Live workflow</span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {SWAP_STEPS.map((step: SwapStep, index) => (
            <div key={step} className="flex items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                  index === stepIndex
                    ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm ring-2 ring-purple/30"
                    : index < stepIndex
                      ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm"
                      : "border-edge bg-paper-bright text-muted"
                }`}
              >
                {step.replace("_", " ")}
              </span>
              {index < SWAP_STEPS.length - 1 ? (
                <span className="text-muted/60">→</span>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-edge/70">
          <div
            className="h-full rounded-full bg-forest-main transition-[width] duration-700"
            style={{ width: `${((stepIndex + 1) / SWAP_STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={trigger}
          className="primary-button px-4 py-2.5 text-[11px]"
        >
          Trigger Atomic Swap
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="secondary-button px-4 py-2.5 text-[11px]"
        >
          Review 3-way confirmation
        </button>
        <Link
          href="/rgp/RGP-DEMO-7F3A"
          className="ghost-button px-4 py-2.5 text-[11px]"
        >
          Open QR gate pass →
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
                  detail: "Part MRP ₹1,450 + 15% urgency bounty ₹218",
                  amount: "₹1,668",
                },
                {
                  label: "Factory B payout",
                  detail: "Instant credits released to storekeeper ledger",
                  amount: "₹1,668",
                },
                {
                  label: "Distributor restock PO",
                  detail: "Automated wholesale replacement order #PO-4471",
                  amount: "PO created",
                },
              ].map((row) => (
                <div key={row.label} className="soft-card flex items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-ink">{row.label}</p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{row.detail}</p>
                  </div>
                  <span className="rounded-full border border-forest-soft/30 bg-forest-pale px-3 py-1.5 text-[11px] font-bold tracking-[0.02em] text-forest-deep">
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setStepIndex(5);
                  setOpen(false);
                }}
                className="primary-button flex-1 px-4 py-3 text-[11px]"
              >
                Confirm and issue RGP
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
