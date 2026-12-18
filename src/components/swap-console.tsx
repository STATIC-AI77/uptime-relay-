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
    <div className="space-y-4">
      <div className="border border-edge bg-black/20 p-4">
        <p className="label mb-3">Swap state</p>
        <div className="flex flex-wrap items-center gap-1">
          {SWAP_STEPS.map((step: SwapStep, index) => (
            <div key={step} className="flex items-center gap-1">
              <span
                className={`px-2 py-1 text-[9px] uppercase tracking-[0.1em] ${
                  index <= stepIndex ? "bg-accent text-black" : "bg-white/5 text-white/25"
                }`}
              >
                {step.replace("_", " ")}
              </span>
              {index < SWAP_STEPS.length - 1 ? (
                <span className="text-white/20">→</span>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3 h-1 w-full bg-white/10">
          <div
            className="h-full bg-accent transition-[width] duration-700"
            style={{ width: `${((stepIndex + 1) / SWAP_STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={trigger}
          className="border border-accent bg-accent px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-black"
        >
          Trigger Atomic Swap
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="border border-edge px-4 py-2 text-[11px] uppercase tracking-[0.12em] text-white/60"
        >
          Review 3-way confirmation
        </button>
        <Link
          href="/rgp/RGP-DEMO-7F3A"
          className="border border-edge px-4 py-2 text-[11px] uppercase tracking-[0.12em] text-white/60"
        >
          Open QR gate pass →
        </Link>
      </div>

      {open ? (
        <div className="fixed inset-0 z-500 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl border border-accent bg-panel p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-accent">
                3-way atomic swap confirmation
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-white/50 hover:text-white"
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
                <div key={row.label} className="border border-edge bg-black/30 p-4">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-white">{row.label}</span>
                    <span className="text-sm font-bold text-accent">{row.amount}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-white/45">{row.detail}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setStepIndex(5);
                setOpen(false);
              }}
              className="mt-5 w-full bg-accent py-3 text-xs font-bold uppercase tracking-[0.12em] text-black"
            >
              Confirm and issue RGP
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
