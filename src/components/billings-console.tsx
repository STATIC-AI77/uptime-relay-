"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { isUptimeEvent } from "../../contract/events";
import type {
  BillingSummary,
  BillingTransaction,
  EscrowPaymentStatus,
  VerifyPaymentResponse,
} from "../../contract/types";
import { EscrowCheckoutDrawer } from "@/components/escrow-checkout-drawer";
import { useOrg } from "@/components/org-provider";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { formatInr, formatShortPaymentId } from "@/lib/escrow";
import { useEscrowCheckout } from "@/lib/use-escrow-checkout";

type FilterTab = "ALL" | EscrowPaymentStatus;

const FILTER_TABS: Array<{ key: FilterTab; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "AUTHORIZED", label: "Escrow Held" },
  { key: "CAPTURED", label: "Bought / Settled" },
  { key: "VOIDED_REFUNDED", label: "Voided / Refunded" },
  { key: "SIMULATED", label: "Demo Mode" },
];

function computeSummary(transactions: BillingTransaction[]): BillingSummary {
  let pendingCount = 0;
  let authorizedCount = 0;
  let capturedCount = 0;
  let simulatedCount = 0;
  let escrowHeldInr = 0;
  let pendingAmountInr = 0;
  let settledAmountInr = 0;

  for (const txn of transactions) {
    const total = txn.escrowBreakdown.totalInr;
    if (txn.paymentStatus === "PENDING") {
      pendingCount += 1;
      pendingAmountInr += total;
    } else if (txn.paymentStatus === "AUTHORIZED") {
      authorizedCount += 1;
      escrowHeldInr += total;
    } else if (txn.paymentStatus === "CAPTURED") {
      capturedCount += 1;
      settledAmountInr += total;
    } else if (txn.paymentStatus === "SIMULATED") {
      simulatedCount += 1;
      escrowHeldInr += total;
    }
  }

  return {
    totalCount: transactions.length,
    pendingCount,
    authorizedCount,
    capturedCount,
    simulatedCount,
    totalSpentInr: settledAmountInr + escrowHeldInr,
    escrowHeldInr,
    pendingAmountInr,
    settledAmountInr,
  };
}

function StatusCell({ txn }: { txn: BillingTransaction }) {
  if (txn.paymentStatus === "PENDING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-warning">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-warning" />
        Pending Payment
      </span>
    );
  }
  return (
    <PaymentStatusBadge
      status={txn.paymentStatus}
      paymentId={txn.razorpayPaymentId}
    />
  );
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function BillingsConsole() {
  const { notify } = useToast();
  const { org } = useOrg();
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [query, setQuery] = useState("");
  const [selectedTxn, setSelectedTxn] = useState<BillingTransaction | null>(null);
  const [checkoutTxn, setCheckoutTxn] = useState<BillingTransaction | null>(null);

  const orgId = org?.id;

  const loadBillings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.listBillings({ unitId: orgId });
      setTransactions(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load billing records.");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    let active = true;
    apiClient
      .listBillings({ unitId: orgId })
      .then((res) => {
        if (!active) return;
        setTransactions(res.transactions);
        setError(null);
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          const swapParam = sp.get("swapId");
          const invParam = sp.get("invoice");
          if (swapParam || invParam) {
            const match = res.transactions.find(
              (txn) =>
                (swapParam && (txn.swapId === swapParam || txn.id === swapParam)) ||
                (invParam && txn.invoiceNumber === invParam),
            );
            if (match) setSelectedTxn(match);
          }
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load billing records.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orgId]);

  // Keep open invoice & ledger live when payments update from gate scans or checkout.
  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      if (!isUptimeEvent(event) || event.type !== "payment.updated") return;
      setTransactions((current) =>
        current.map((txn) => {
          const matchSwap = txn.swapId === event.payload.swapId;
          const matchRgp =
            Boolean(txn.rgpToken) && txn.rgpToken === event.payload.rgpToken;
          if (!matchSwap && !matchRgp) return txn;
          const updated: BillingTransaction = {
            ...txn,
            paymentStatus: event.payload.paymentStatus,
            razorpayPaymentId:
              event.payload.razorpayPaymentId ?? txn.razorpayPaymentId,
            escrowBreakdown: event.payload.escrowBreakdown ?? txn.escrowBreakdown,
            swapStatus:
              event.payload.paymentStatus === "CAPTURED"
                ? "COMPLETED"
                : txn.swapStatus,
            capturedAt:
              event.payload.paymentStatus === "CAPTURED"
                ? txn.capturedAt ?? event.at
                : txn.capturedAt,
            settledAt:
              event.payload.paymentStatus === "CAPTURED"
                ? txn.settledAt ?? event.at
                : txn.settledAt,
          };
          setSelectedTxn((sel) => (sel?.id === txn.id ? updated : sel));
          return updated;
        }),
      );
    });
    return () => handle.unsubscribe();
  }, []);

  const handleCheckoutVerified = useCallback((res: VerifyPaymentResponse) => {
    setTransactions((current) =>
      current.map((txn) => {
        if (txn.swapId !== res.swap.id) return txn;
        const updated: BillingTransaction = {
          ...txn,
          paymentStatus: res.paymentStatus,
          razorpayPaymentId: res.swap.razorpayPaymentId ?? txn.razorpayPaymentId,
          rgpToken: res.rgp?.token ?? txn.rgpToken,
          escrowBreakdown: res.escrowBreakdown,
          swapStatus: res.swap.status,
          authorizedAt: txn.authorizedAt ?? new Date().toISOString(),
        };
        setSelectedTxn((sel) => (sel?.id === txn.id ? updated : sel));
        return updated;
      }),
    );
  }, []);

  const escrow = useEscrowCheckout({
    notify,
    onSwapVerified: handleCheckoutVerified,
  });

  const summary = useMemo(() => computeSummary(transactions), [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (filter !== "ALL" && txn.paymentStatus !== filter) return false;
      if (!q) return true;
      return (
        txn.invoiceNumber.toLowerCase().includes(q) ||
        txn.sku.toLowerCase().includes(q) ||
        txn.partName.toLowerCase().includes(q) ||
        txn.swapId.toLowerCase().includes(q) ||
        (txn.razorpayPaymentId ?? "").toLowerCase().includes(q) ||
        txn.seller.name.toLowerCase().includes(q) ||
        txn.buyer.name.toLowerCase().includes(q)
      );
    });
  }, [filter, query, transactions]);

  function openCheckout(txn: BillingTransaction) {
    setCheckoutTxn(txn);
    escrow.setSwapId(txn.swapId);
    escrow.setPaymentStatus(txn.paymentStatus);
    escrow.setRazorpayPaymentId(txn.razorpayPaymentId ?? null);
    escrow.setServerBreakdown(txn.escrowBreakdown);
    escrow.setRgpToken(txn.rgpToken ?? "");
    escrow.setError(null);
  }

  useEffect(() => {
    if (!selectedTxn) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedTxn(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedTxn]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="metric-card">
          <p className="label">Total committed</p>
          <p className="mt-2 text-2xl font-bold tracking-[-0.03em] text-ink">
            {formatInr(summary.totalSpentInr)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summary.totalCount} total transaction{summary.totalCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="metric-card">
          <p className="label text-success">Bought / Settled</p>
          <p className="mt-2 text-2xl font-bold tracking-[-0.03em] text-success">
            {formatInr(summary.settledAmountInr)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summary.capturedCount} captured on gate scan
          </p>
        </div>
        <div className="metric-card">
          <p className="label text-amber-800">Escrow held</p>
          <p className="mt-2 text-2xl font-bold tracking-[-0.03em] text-amber-800">
            {formatInr(summary.escrowHeldInr)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summary.authorizedCount} authorized · {summary.simulatedCount} demo
          </p>
        </div>
        <div className="metric-card">
          <p className="label text-warning">Pending payment</p>
          <p className="mt-2 text-2xl font-bold tracking-[-0.03em] text-warning">
            {formatInr(summary.pendingAmountInr)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summary.pendingCount} awaiting escrow lock
          </p>
        </div>
      </div>

      <section className="panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-4">
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`chip whitespace-nowrap transition ${
                  filter === tab.key ? "chip-active" : "hover:border-forest-soft"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search invoice, SKU, pay_..."
              className="control w-full px-3 py-2 text-xs sm:w-64"
            />
            <button
              type="button"
              onClick={() => void loadBillings()}
              disabled={loading}
              className="secondary-button shrink-0 px-3.5 py-2 text-[10px]"
            >
              {loading ? "Loading…" : "Refresh"}
            </button>
          </div>
        </div>

        {error ? (
          <div className="soft-card border-danger mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-xs text-danger">{error}</p>
            <button
              type="button"
              onClick={() => void loadBillings()}
              className="secondary-button border-danger/40 px-3 py-1.5 text-[10px] text-danger"
            >
              Retry
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="mt-4 space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`billing-skel-${idx}`}
                className="soft-card h-16 animate-pulse bg-paper/70"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state mt-4 text-xs">
            No transactions match this filter. Book a part in{" "}
            <Link href="/marketplace" className="underline">
              /marketplace
            </Link>{" "}
            or create an Atomic Swap in{" "}
            <Link href="/crisis" className="underline">
              /crisis
            </Link>
            .
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-edge text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  <th className="py-3 pr-4">Invoice & Date</th>
                  <th className="py-3 pr-4">Part / SKU</th>
                  <th className="py-3 pr-4">Counterparty</th>
                  <th className="py-3 pr-4">Mode</th>
                  <th className="py-3 pr-4">Payment Status</th>
                  <th className="py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge/70">
                {filtered.map((txn) => (
                  <tr
                    key={txn.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTxn(txn)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedTxn(txn);
                      }
                    }}
                    className="cursor-pointer transition hover:bg-forest-pale/40 focus:bg-forest-pale/40 focus:outline-none"
                  >
                    <td className="py-3.5 pr-4 align-top">
                      <p className="font-mono font-semibold text-forest-deep">
                        {txn.invoiceNumber}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {formatDateShort(txn.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 align-top">
                      <p className="font-semibold text-ink">{txn.partName}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted">
                        {txn.sku} · Qty {txn.quantity}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 align-top">
                      <p className="font-medium text-ink-soft">
                        {txn.direction === "SOLD" || txn.direction === "LENT"
                          ? txn.buyer.name
                          : txn.seller.name}
                      </p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">
                        {txn.direction}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 align-top">
                      <span className="chip text-[9px]">
                        {txn.escrowBreakdown.swapMode === "DIRECT_BUY"
                          ? "Direct Buy"
                          : "Borrow & Replace"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 align-top">
                      <StatusCell txn={txn} />
                    </td>
                    <td className="py-3.5 text-right align-top">
                      <p className="font-mono text-sm font-bold text-ink">
                        {formatInr(txn.escrowBreakdown.totalInr)}
                      </p>
                      <p className="mt-0.5 text-[10px] font-medium text-forest-main">
                        View invoice →
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedTxn ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1100] items-start overflow-y-auto p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice ${selectedTxn.invoiceNumber}`}
          onClick={() => setSelectedTxn(null)}
        >
          <div
            className="modal-card my-4 w-full max-w-3xl p-5 sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
              <div className="min-w-0">
                <p className="label text-purple">GST-Style Escrow Invoice</p>
                <h3 className="mt-2 font-mono text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl">
                  {selectedTxn.invoiceNumber}
                </h3>
                <p className="mt-1 text-xs text-muted">
                  Issued {formatDateTime(selectedTxn.createdAt)} · Swap{" "}
                  <span className="font-mono">{selectedTxn.swapId}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="secondary-button h-10 w-10 shrink-0 px-0 text-base print:hidden"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-paper px-4 py-3">
              <div className="space-y-0.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Payment Status
                </p>
                <div className="pt-1">
                  <StatusCell txn={selectedTxn} />
                </div>
              </div>
              <div className="text-left text-[11px] text-ink-soft sm:text-right">
                {selectedTxn.razorpayOrderId ? (
                  <p>
                    Order ID:{" "}
                    <span className="font-mono text-ink">
                      {selectedTxn.razorpayOrderId}
                    </span>
                  </p>
                ) : null}
                {selectedTxn.razorpayPaymentId ? (
                  <p>
                    Payment ID:{" "}
                    <span className="font-mono text-ink">
                      {formatShortPaymentId(selectedTxn.razorpayPaymentId)}
                    </span>
                  </p>
                ) : null}
                {selectedTxn.capturedAt ? (
                  <p className="text-success">
                    Settled: {formatDateTime(selectedTxn.capturedAt)}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="soft-card p-4">
                <p className="label">Billed To (Buyer / Borrower)</p>
                <p className="mt-2 text-sm font-semibold text-ink">
                  {selectedTxn.buyer.name}
                </p>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {selectedTxn.buyer.unitId}
                </p>
                <p className="mt-1 text-[11px] text-ink-soft">
                  GSTIN: {selectedTxn.buyer.gstin ?? "—"}
                </p>
                {selectedTxn.buyer.zone ? (
                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">
                    {selectedTxn.buyer.zone.replace(/_/g, " ")}
                  </p>
                ) : null}
              </div>
              <div className="soft-card p-4">
                <p className="label">Supplied By (Seller / Lender)</p>
                <p className="mt-2 text-sm font-semibold text-ink">
                  {selectedTxn.seller.name}
                </p>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {selectedTxn.seller.unitId}
                </p>
                <p className="mt-1 text-[11px] text-ink-soft">
                  GSTIN: {selectedTxn.seller.gstin ?? "—"}
                </p>
                {selectedTxn.seller.zone ? (
                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">
                    {selectedTxn.seller.zone.replace(/_/g, " ")}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="soft-card mt-5 p-4">
              <p className="label mb-3">Line Items & Escrow Breakdown</p>
              <div className="space-y-2 text-xs">
                <div className="flex items-start justify-between gap-3 border-b border-edge/70 pb-2.5">
                  <div>
                    <p className="font-semibold text-ink">{selectedTxn.partName}</p>
                    <p className="font-mono text-[10px] text-muted">
                      {selectedTxn.sku} · Qty {selectedTxn.quantity} ·{" "}
                      {selectedTxn.escrowBreakdown.swapMode === "DIRECT_BUY"
                        ? "Dealer Quoted Price"
                        : "Part MRP"}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-ink">
                    {formatInr(selectedTxn.escrowBreakdown.partMrpInr)}
                  </span>
                </div>
                {selectedTxn.escrowBreakdown.swapMode !== "DIRECT_BUY" ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-soft">
                      15% Urgency Bounty (to Lending Unit)
                    </span>
                    <span className="font-mono text-ink">
                      {formatInr(selectedTxn.escrowBreakdown.bountyInr)}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-ink-soft">2% Platform Fee (UptimeRelay)</span>
                  <span className="font-mono text-ink">
                    {formatInr(selectedTxn.escrowBreakdown.platformFeeInr)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-edge pt-3 text-sm font-bold text-ink">
                  <span>Total Escrow Amount</span>
                  <span className="font-mono text-base text-forest-deep">
                    {formatInr(selectedTxn.escrowBreakdown.totalInr)}
                  </span>
                </div>
              </div>
            </div>

            <div className="soft-card mt-4 bg-paper/70 p-4 text-[11px] leading-5 text-ink-soft">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-forest-deep">
                  3-Way Auto-Settlement Split
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
                    selectedTxn.paymentStatus === "CAPTURED"
                      ? "bg-success-soft text-success"
                      : selectedTxn.paymentStatus === "VOIDED_REFUNDED"
                        ? "bg-danger-soft text-danger"
                        : selectedTxn.paymentStatus === "AUTHORIZED" ||
                            selectedTxn.paymentStatus === "SIMULATED"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-edge/60 text-muted"
                  }`}
                >
                  {selectedTxn.paymentStatus === "CAPTURED"
                    ? "Dispatched"
                    : selectedTxn.paymentStatus === "VOIDED_REFUNDED"
                      ? "Voided / ₹0 Charged"
                      : selectedTxn.paymentStatus === "AUTHORIZED" ||
                          selectedTxn.paymentStatus === "SIMULATED"
                        ? "Queued until gate scan"
                        : "Pending escrow lock"}
                </span>
              </div>
              <p className="text-muted">
                {selectedTxn.escrowBreakdown.swapMode === "DIRECT_BUY"
                  ? `Quoted Price (${formatInr(selectedTxn.escrowBreakdown.partMrpInr)}) → Dealer · Platform Fee (${formatInr(selectedTxn.escrowBreakdown.platformFeeInr)}) → UptimeRelay.`
                  : `Bounty (${formatInr(selectedTxn.escrowBreakdown.bountyInr)}) → Lender · MRP (${formatInr(selectedTxn.escrowBreakdown.partMrpInr)}) → Auto-Restock PO · Platform Fee (${formatInr(selectedTxn.escrowBreakdown.platformFeeInr)}) → UptimeRelay.`}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-edge pt-4 print:hidden">
              {selectedTxn.paymentStatus === "PENDING" ? (
                <button
                  type="button"
                  onClick={() => openCheckout(selectedTxn)}
                  className="primary-button px-4 py-2.5 text-[11px]"
                >
                  Lock {formatInr(selectedTxn.escrowBreakdown.totalInr)} Escrow
                </button>
              ) : null}
              {selectedTxn.rgpToken ? (
                <>
                  <Link
                    href={`/rgp/${encodeURIComponent(selectedTxn.rgpToken)}`}
                    className="secondary-button px-4 py-2.5 text-[11px]"
                  >
                    Open Gate Pass ({selectedTxn.rgpToken}) →
                  </Link>
                  <Link
                    href={`/rgp/verify/${encodeURIComponent(selectedTxn.rgpToken)}`}
                    className="secondary-button px-4 py-2.5 text-[11px]"
                  >
                    Verify at Gate →
                  </Link>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => window.print()}
                className="ghost-button px-4 py-2.5 text-[11px]"
              >
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="secondary-button ml-auto px-4 py-2.5 text-[11px]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <EscrowCheckoutDrawer
        open={Boolean(checkoutTxn)}
        title={
          checkoutTxn
            ? `Escrow Checkout · ${checkoutTxn.invoiceNumber}`
            : "Escrow Checkout"
        }
        subtitle="Authorize funds in escrow via Razorpay Test Mode. Money stays held until MIDC gate security scans the QR Returnable Gate Pass."
        breakdown={
          escrow.serverBreakdown ??
          checkoutTxn?.escrowBreakdown ?? {
            partMrpInr: 0,
            bountyInr: 0,
            platformFeeInr: 0,
            totalInr: 0,
            swapMode: "BORROW_REPLACE",
          }
        }
        paymentStatus={escrow.paymentStatus}
        razorpayPaymentId={escrow.razorpayPaymentId}
        rgpToken={escrow.rgpToken}
        rgpQrUrl={escrow.rgpQrUrl}
        paying={escrow.paying}
        error={escrow.error}
        fallbackRecommended={escrow.fallbackRecommended}
        onLockRazorpay={() =>
          void escrow.lockEscrowViaRazorpay(async () => checkoutTxn?.swapId ?? null)
        }
        onSimulate={() =>
          void escrow.simulateEscrow(async () => checkoutTxn?.swapId ?? null)
        }
        onClose={() => setCheckoutTxn(null)}
      />
    </div>
  );
}
