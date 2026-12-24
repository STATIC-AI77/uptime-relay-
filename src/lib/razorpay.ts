export const RAZORPAY_CHECKOUT_URL = "https://checkout.razorpay.com/v1/checkout.js";
const SCRIPT_LOAD_TIMEOUT_MS = 5_000;

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
}

export interface RazorpayErrorResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: "INR" | string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    backdropclose?: boolean;
  };
  theme?: {
    color?: string;
  };
}

export interface RazorpayInstance {
  open: () => void;
  close?: () => void;
  on?: (event: "payment.failed", callback: (response: RazorpayErrorResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let inFlightLoad: Promise<void> | null = null;

/**
 * Dynamically loads Razorpay Standard Checkout (`checkout.js`) with a 5s timeout.
 * Rejects cleanly when offline, blocked by an ad-blocker, or slow so the UI can
 * surface the offline escrow simulation fallback.
 */
export function loadRazorpayScript(timeoutMs = SCRIPT_LOAD_TIMEOUT_MS): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout can only load in the browser."));
  }

  if (typeof window.Razorpay === "function") {
    return Promise.resolve();
  }

  if (inFlightLoad) {
    return inFlightLoad;
  }

  inFlightLoad = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_URL}"]`,
    );

    const script = existing ?? document.createElement("script");
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!existing || !window.Razorpay) {
        script.remove();
      }
      inFlightLoad = null;
      reject(new Error(message));
    };

    const handleLoad = () => {
      if (settled) return;
      if (typeof window.Razorpay !== "function") {
        fail("Razorpay Checkout loaded without initializing window.Razorpay.");
        return;
      }
      settled = true;
      cleanup();
      inFlightLoad = null;
      resolve();
    };

    const handleError = () => {
      fail("Unable to reach Razorpay Checkout. Check network or use Offline Fallback.");
    };

    const timer = window.setTimeout(() => {
      fail("Razorpay Checkout timed out after 5s. Use Offline Fallback to continue.");
    }, timeoutMs);

    script.addEventListener("load", handleLoad);
    script.addEventListener("error", handleError);

    if (!existing) {
      script.src = RAZORPAY_CHECKOUT_URL;
      script.async = true;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
  });

  return inFlightLoad;
}
