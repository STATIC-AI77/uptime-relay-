"use client";

import { useRef, useState } from "react";
import type { VerifyRgpReturnResponse } from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

export function ReturnVerification({ token }: { token: string }) {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [imageBase64, setImageBase64] = useState("");
  const [notes, setNotes] = useState("");
  const [autoCompleteSwap, setAutoCompleteSwap] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VerifyRgpReturnResponse | null>(null);

  async function verify() {
    if (!imageBase64) {
      notify("Attach a return photo first.", "error");
      return;
    }
    setBusy(true);
    try {
      const response = await apiClient.verifyRgpReturn(token, {
        imageBase64,
        notes: notes || undefined,
        autoCompleteSwap,
      });
      setResult(response);
      notify(
        response.verified
          ? `Return verified · swap ${response.swap.status}`
          : "Return verification found discrepancies.",
        response.verified ? "info" : "error",
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Return verification failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            setImageBase64(await readImage(file));
            setResult(null);
          } catch (error) {
            notify(error instanceof Error ? error.message : "Image upload failed.", "error");
          }
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="upload-zone min-h-[132px] w-full cursor-pointer px-5 py-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
      >
        <span className="mb-2 text-xl text-forest-main">◎</span>
        {imageBase64 ? "Retake return photo" : "Verify Return Photo"}
      </button>
      {imageBase64 ? (
        <div className="overflow-hidden rounded-2xl border border-edge bg-paper-bright p-1 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageBase64} alt="Returned part" className="h-36 w-full rounded-xl object-cover" />
        </div>
      ) : null}
      <input
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Sealed SKF box returned intact"
        className="control w-full px-3 py-2.5 text-xs"
      />
      <label className="flex items-center gap-3 rounded-xl border border-edge bg-paper/70 px-3 py-3 text-[11px] text-ink-soft">
        <input
          type="checkbox"
          checked={autoCompleteSwap}
          onChange={(event) => setAutoCompleteSwap(event.target.checked)}
          className="h-4 w-4"
        />
        <span>Auto-complete swap on successful verification</span>
      </label>
      <button
        type="button"
        onClick={() => void verify()}
        disabled={busy || !imageBase64}
        className="primary-button w-full px-4 py-3 text-[11px] disabled:opacity-45"
      >
        {busy ? "Verifying…" : "Run vision verification"}
      </button>
      {result ? (
        <div className="soft-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span
              className={`status-pill ${
                result.verified ? "border-success text-success" : "border-danger text-danger"
              }`}
            >
              {result.verified ? "VERIFIED" : "DISCREPANCY"}
            </span>
            <span className="rounded-full border border-edge bg-paper-bright px-2.5 py-1 text-[10px] font-semibold tracking-[0.06em] text-muted">
              {Math.round(result.confidence * 100)}% confidence
            </span>
          </div>
          <p className="mt-4 text-[12px] leading-6 text-ink-soft">{result.reasoning}</p>
          <div className="mt-4 grid gap-2 text-center text-[10px] font-semibold uppercase tracking-[0.08em] sm:grid-cols-3">
            <span className={`rounded-xl border px-2.5 py-2 ${result.matchedSku ? "border-success/25 bg-success-soft text-success" : "border-danger/25 bg-danger-soft text-danger"}`}>
              SKU {result.matchedSku ? "match" : "mismatch"}
            </span>
            <span className={`rounded-xl border px-2.5 py-2 ${result.quantityMatched ? "border-success/25 bg-success-soft text-success" : "border-danger/25 bg-danger-soft text-danger"}`}>
              Qty {result.quantityMatched ? "match" : "mismatch"}
            </span>
            <span className={`rounded-xl border px-2.5 py-2 ${result.conditionOk ? "border-success/25 bg-success-soft text-success" : "border-danger/25 bg-danger-soft text-danger"}`}>
              Condition {result.conditionOk ? "ok" : "issue"}
            </span>
          </div>
          {result.discrepancies.length > 0 ? (
            <ul className="mt-4 space-y-2 rounded-xl border border-danger/20 bg-danger-soft/60 px-3 py-3">
              {result.discrepancies.map((item) => (
                <li key={item} className="text-[11px] text-danger">— {item}</li>
              ))}
            </ul>
          ) : null}
          <p className="mt-4 inline-flex max-w-full break-all rounded-full border border-forest-soft/30 bg-forest-pale px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-forest-main">
            Swap {result.swap.id} · {result.swap.status}
          </p>
        </div>
      ) : null}
    </div>
  );
}
