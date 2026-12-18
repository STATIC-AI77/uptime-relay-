"use client";

import { useEffect, useState } from "react";
import type { RgpVerifyResponse } from "../../contract/types";
import { Field, Panel } from "@/components/ui";
import { apiClient } from "@/lib/api";

export function RgpVerifier({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RgpVerifyResponse | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .verifyRgp(token)
      .then((res) => {
        if (!active) return;
        setResult(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Verification request failed");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <Panel title="Verification result">
        <div className="soft-card animate-pulse px-5 py-7 text-center text-xs text-muted">
          Checking gate pass {token} against UptimeRelay API…
        </div>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel title="Verification result">
        <div className="soft-card border-danger border-2 px-5 py-7 text-center">
          <p className="text-lg font-bold uppercase tracking-[0.12em] text-danger">
            Verification Unavailable
          </p>
          <p className="mt-2 text-xs text-ink-soft">{error}</p>
        </div>
      </Panel>
    );
  }

  const verified = Boolean(result?.verified);
  const gp = result?.gatePass;

  return (
    <Panel title="Verification result">
      <div
        className={`soft-card border-2 px-5 py-7 text-center ${
          verified ? "border-success" : "border-danger"
        }`}
      >
        <p
          className={`text-lg font-bold uppercase tracking-[0.12em] ${
            verified ? "text-success" : "text-danger"
          }`}
        >
          {verified
            ? "Verified — Cleared for MIDC Exit"
            : "Invalid or Unknown RGP Token"}
        </p>
        {!verified && result?.message ? (
          <p className="mt-2 text-xs text-ink-soft">{result.message}</p>
        ) : null}
      </div>

      {verified && gp ? (
        <div className="mt-6">
          <Field label="Pass token" value={gp.token ?? token} />
          <Field label="Status" value={gp.status ?? "ACTIVE"} />
          <Field
            label="Part SKU"
            value={gp.sku ?? gp.authorizedItems?.[0]?.sku ?? "—"}
          />
          <Field
            label="Part"
            value={gp.partName ?? gp.authorizedItems?.[0]?.name ?? "—"}
          />
          <Field
            label="Quantity"
            value={gp.quantity ?? gp.authorizedItems?.[0]?.quantity ?? "—"}
          />
          {gp.borrowerGstin ? (
            <Field label="Borrower GSTIN" value={gp.borrowerGstin} />
          ) : null}
          {gp.lenderGstin ? (
            <Field label="Lender GSTIN" value={gp.lenderGstin} />
          ) : null}
          {gp.lenderUnitId ? (
            <Field label="Lender unit" value={gp.lenderUnitId} />
          ) : null}
          {gp.borrowerUnitId ? (
            <Field label="Collecting unit" value={gp.borrowerUnitId} />
          ) : null}
          {gp.issuedAt ? (
            <Field
              label="Issued at"
              value={new Date(gp.issuedAt).toLocaleString()}
            />
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
