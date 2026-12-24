"use client";

import { useCallback, useEffect, useState } from "react";
import { isUptimeEvent } from "../../contract/events";
import type {
  EscrowBreakdown,
  EscrowPaymentStatus,
  MarketplaceSwap,
  VerifyPaymentResponse,
} from "../../contract/types";
import { apiClient } from "@/lib/api";
import { dataUrlFor } from "@/lib/qr";
import { loadRazorpayScript } from "@/lib/razorpay";
import { patchWorkflowState } from "@/lib/workflow-state";

export function useEscrowCheckout({
  notify,
  onSwapVerified,
  onRgpIssued,
}: {
  notify: (message: string, tone?: "error" | "info") => void;
  onSwapVerified?: (res: VerifyPaymentResponse) => void;
  onRgpIssued?: (token: string) => void;
}) {
  const [swapId, setSwapId] = useState<string>("");
  const [paymentStatus, setPaymentStatus] = useState<EscrowPaymentStatus>("PENDING");
  const [razorpayPaymentId, setRazorpayPaymentId] = useState<string | null>(null);
  const [serverBreakdown, setServerBreakdown] = useState<EscrowBreakdown | null>(null);
  const [rgpToken, setRgpToken] = useState<string>("");
  const [rgpQr, setRgpQr] = useState<{ token: string; url: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackRecommended, setFallbackRecommended] = useState(false);

  const resetFromSwap = useCallback((swap: MarketplaceSwap) => {
    setSwapId(swap.id);
    setPaymentStatus(swap.paymentStatus ?? "PENDING");
    setRazorpayPaymentId(swap.razorpayPaymentId ?? null);
    setServerBreakdown(swap.escrowBreakdown ?? null);
    setError(null);
    setFallbackRecommended(false);
  }, []);

  const applyVerifyResult = useCallback(
    (res: VerifyPaymentResponse) => {
      const token = res.rgp?.token ?? "";
      setSwapId(res.swap.id);
      setPaymentStatus(res.paymentStatus);
      setRazorpayPaymentId(res.swap.razorpayPaymentId ?? null);
      setServerBreakdown(res.escrowBreakdown);
      setFallbackRecommended(false);
      setError(null);
      if (token) {
        setRgpToken(token);
        onRgpIssued?.(token);
      }
      onSwapVerified?.(res);
      patchWorkflowState({
        swapId: res.swap.id,
        swapStatus: res.swap.status,
        rgpToken: token || undefined,
        paymentStatus: res.paymentStatus,
        razorpayPaymentId: res.swap.razorpayPaymentId ?? null,
        escrowBreakdown: res.escrowBreakdown,
      });
    },
    [onRgpIssued, onSwapVerified],
  );

  const simulateEscrow = useCallback(
    async (resolveSwapId: () => Promise<string | null>) => {
      setPaying(true);
      setError(null);
      try {
        const activeId = await resolveSwapId();
        if (!activeId) return;
        const res = await apiClient.verifyPayment(activeId, { simulate: true });
        applyVerifyResult(res);
        notify(`Escrow locked in Demo Mode. Gate Pass ${res.rgp.token} issued.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to simulate escrow.";
        setError(msg);
        notify(msg, "error");
      } finally {
        setPaying(false);
      }
    },
    [applyVerifyResult, notify],
  );

  const lockEscrowViaRazorpay = useCallback(
    async (resolveSwapId: () => Promise<string | null>) => {
      setPaying(true);
      setError(null);
      setFallbackRecommended(false);
      try {
        const activeId = await resolveSwapId();
        if (!activeId) {
          setPaying(false);
          return;
        }

        const order = await apiClient.createPaymentOrder(activeId);
        setServerBreakdown(order.escrowBreakdown);

        if (order.mode === "SIMULATED") {
          const res = await apiClient.verifyPayment(activeId, { simulate: true });
          applyVerifyResult(res);
          notify(`Escrow Locked (Demo Mode). Gate Pass ${res.rgp.token} ready.`);
          setPaying(false);
          return;
        }

        if (!order.keyId || !order.orderId) {
          throw new Error(
            "Payment order did not include Razorpay keyId/orderId. Use Offline Fallback.",
          );
        }

        try {
          await loadRazorpayScript(5_000);
        } catch (scriptErr) {
          const scriptMsg =
            scriptErr instanceof Error
              ? scriptErr.message
              : "Could not load Razorpay Checkout. Use Offline Fallback.";
          setFallbackRecommended(true);
          setError(scriptMsg);
          notify(scriptMsg, "error");
          setPaying(false);
          return;
        }

        if (typeof window.Razorpay !== "function") {
          setFallbackRecommended(true);
          const msg = "Razorpay Checkout unavailable. Use Simulate Escrow (Offline Fallback).";
          setError(msg);
          notify(msg, "error");
          setPaying(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: "UptimeRelay Escrow",
          description: "Atomic Swap Escrow Hold",
          order_id: order.orderId,
          theme: { color: "#173d32" },
          modal: {
            ondismiss: () => {
              setPaying(false);
              notify("Razorpay Checkout closed before authorization.");
            },
          },
          handler: async (response) => {
            try {
              const verified = await apiClient.verifyPayment(activeId, {
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              applyVerifyResult(verified);
              notify(
                `Escrow Held (Razorpay Authorized). Gate Pass ${verified.rgp.token} unlocked!`,
              );
            } catch (verifyErr) {
              const msg =
                verifyErr instanceof Error
                  ? verifyErr.message
                  : "Signature verification failed. Use Offline Fallback if needed.";
              setError(msg);
              setFallbackRecommended(true);
              notify(msg, "error");
            } finally {
              setPaying(false);
            }
          },
        });

        rzp.on?.("payment.failed", (failed) => {
          const reason = failed.error?.description ?? "Razorpay payment authorization failed.";
          setError(reason);
          setFallbackRecommended(true);
          notify(reason, "error");
          setPaying(false);
        });

        rzp.open();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to initialize Razorpay escrow.";
        setError(msg);
        setFallbackRecommended(true);
        notify(msg, "error");
        setPaying(false);
      }
    },
    [applyVerifyResult, notify],
  );

  // Realtime listener for gate-scan payment capture updates.
  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      if (!isUptimeEvent(event) || event.type !== "payment.updated") return;
      const matchesSwap = Boolean(swapId && event.payload.swapId === swapId);
      const matchesRgp = Boolean(rgpToken && event.payload.rgpToken === rgpToken);
      if (!matchesSwap && !matchesRgp) return;

      setPaymentStatus(event.payload.paymentStatus);
      if (event.payload.razorpayPaymentId !== undefined) {
        setRazorpayPaymentId(event.payload.razorpayPaymentId);
      }
      if (event.payload.escrowBreakdown) {
        setServerBreakdown(event.payload.escrowBreakdown);
      }
      if (event.payload.paymentStatus === "CAPTURED") {
        notify("Escrow Settled (Razorpay Captured) on gate scan!");
      }
      patchWorkflowState({
        paymentStatus: event.payload.paymentStatus,
        razorpayPaymentId: event.payload.razorpayPaymentId ?? null,
        escrowBreakdown: event.payload.escrowBreakdown,
      });
    });
    return () => handle.unsubscribe();
  }, [notify, rgpToken, swapId]);

  // Generate QR code data URL when an RGP token is unlocked.
  useEffect(() => {
    if (!rgpToken) return;
    let active = true;
    const origin = (
      typeof window !== "undefined"
        ? window.location.origin
        : (process.env.NEXT_PUBLIC_SITE_URL ?? "https://junction-omega.vercel.app")
    ).replace(/\/+$/, "");
    dataUrlFor(`${origin}/rgp/verify/${encodeURIComponent(rgpToken)}`)
      .then((url) => {
        if (active) setRgpQr({ token: rgpToken, url });
      })
      .catch(() => {
        if (active) setRgpQr(null);
      });
    return () => {
      active = false;
    };
  }, [rgpToken]);

  const rgpQrUrl = rgpQr?.token === rgpToken ? rgpQr.url : "";
  const escrowLocked =
    paymentStatus === "AUTHORIZED" ||
    paymentStatus === "CAPTURED" ||
    paymentStatus === "SIMULATED";

  return {
    paymentStatus,
    razorpayPaymentId,
    serverBreakdown,
    rgpToken,
    rgpQrUrl,
    paying,
    error,
    fallbackRecommended,
    escrowLocked,
    setPaymentStatus,
    setRazorpayPaymentId,
    setServerBreakdown,
    setRgpToken,
    setError,
    setSwapId,
    resetFromSwap,
    lockEscrowViaRazorpay,
    simulateEscrow,
  };
}
