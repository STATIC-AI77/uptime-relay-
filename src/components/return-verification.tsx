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
        className="w-full border border-dashed border-edge bg-black/20 py-5 text-[11px] uppercase tracking-[0.12em] text-white/55 hover:border-accent"
      >
        {imageBase64 ? "Retake return photo" : "Verify Return Photo"}
      </button>
      {imageBase64 ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageBase64} alt="Returned part" className="h-32 w-full border border-edge object-cover" />
      ) : null}
      <input
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Sealed SKF box returned intact"
        className="w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none placeholder:text-white/25"
      />
      <label className="flex items-center gap-2 text-[11px] text-white/55">
        <input
          type="checkbox"
          checked={autoCompleteSwap}
          onChange={(event) => setAutoCompleteSwap(event.target.checked)}
          className="accent-accent"
        />
        Auto-complete swap on successful verification
      </label>
      <button
        type="button"
        onClick={() => void verify()}
        disabled={busy || !imageBase64}
        className="w-full border border-accent bg-accent py-3 text-[11px] font-bold uppercase tracking-[0.12em] text-black disabled:opacity-40"
      >
        {busy ? "Verifying…" : "Run vision verification"}
      </button>
      {result ? (
        <div className="border border-edge bg-black/20 p-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`status-pill ${
                result.verified ? "border-success text-success" : "border-danger text-danger"
              }`}
            >
              {result.verified ? "VERIFIED" : "DISCREPANCY"}
            </span>
            <span className="text-xs text-white/55">
              {Math.round(result.confidence * 100)}% confidence
            </span>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-white/55">{result.reasoning}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
            <span className={result.matchedSku ? "text-success" : "text-danger"}>
              SKU {result.matchedSku ? "match" : "mismatch"}
            </span>
            <span className={result.quantityMatched ? "text-success" : "text-danger"}>
              Qty {result.quantityMatched ? "match" : "mismatch"}
            </span>
            <span className={result.conditionOk ? "text-success" : "text-danger"}>
              Condition {result.conditionOk ? "ok" : "issue"}
            </span>
          </div>
          {result.discrepancies.length > 0 ? (
            <ul className="mt-3 space-y-1">
              {result.discrepancies.map((item) => (
                <li key={item} className="text-[10px] text-danger">— {item}</li>
              ))}
            </ul>
          ) : null}
          <p className="mt-3 text-[10px] uppercase tracking-[0.12em] text-accent">
            Swap {result.swap.id} · {result.swap.status}
          </p>
        </div>
      ) : null}
    </div>
  );
}
