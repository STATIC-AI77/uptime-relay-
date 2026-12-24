import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { ReturnVerification } from "@/components/return-verification";
import { Field, PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";
import { formatInr } from "@/lib/escrow";
import { dataUrlFor } from "@/lib/qr";

export function generateStaticParams() {
  return [{ token: "RGP-DEMO-7F3A" }];
}

export default async function RgpPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [{ token: pass, unit, isFallback }, verifyResult] = await Promise.all([
    apiClient.getRgp(token),
    apiClient.verifyRgp(token).catch(() => null),
  ]);
  const gp = verifyResult?.gatePass;
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://junction-omega.vercel.app"
  ).replace(/\/+$/, "");
  const qr = await dataUrlFor(`${baseUrl}/rgp/verify/${pass.token}`);
  const item = pass.authorizedItems[0];
  return (
    <div>
      <PageHeader
        eyebrow="GST-style digital gate pass"
        title={`RGP ${pass.token}`}
        description={
          isFallback
            ? "Demo preview gate pass (issue a live RGP from an Atomic Swap on /crisis for real backend verification)."
            : "Returnable Gate Pass authorizing inter-factory transfer of matched stock. Show the QR to MIDC gate security."
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Gate pass">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <Field label="Status" value={<StatusPill status={pass.status} />} />
              {verifyResult?.paymentStatus ? (
                <Field
                  label="Escrow"
                  value={
                    <PaymentStatusBadge
                      status={verifyResult.paymentStatus}
                      paymentId={verifyResult.razorpayPaymentId}
                    />
                  }
                />
              ) : null}
              {verifyResult?.escrowBreakdown ? (
                <Field
                  label="Escrow total"
                  value={formatInr(verifyResult.escrowBreakdown.totalInr)}
                />
              ) : null}
              <Field label="Swap ID" value={gp?.swapId ?? verifyResult?.swap?.id ?? "—"} />
              <Field label="Part SKU" value={gp?.sku ?? item?.sku ?? "—"} />
              <Field label="Part" value={gp?.partName ?? item?.name ?? "—"} />
              <Field
                label="Quantity"
                value={
                  gp?.quantity !== undefined
                    ? String(gp.quantity)
                    : `${item?.quantity ?? 0} ${item?.unit ?? ""}`
                }
              />
              <Field label="Issued" value={new Date(pass.issuedAt).toLocaleString()} />
            </div>
            <div>
              <Field label="Borrower GSTIN" value={gp?.borrowerGstin ?? "—"} />
              <Field label="Lender GSTIN" value={gp?.lenderGstin ?? "—"} />
              <Field label="Unit" value={unit?.name ?? gp?.lenderUnitId ?? pass.unitId} />
              <Field label="Recipient" value={gp?.borrowerUnitId ?? pass.recipientName} />
              <Field label="Expires" value={new Date(pass.expiresAt).toLocaleString()} />
            </div>
          </div>
        </Panel>
        <Panel title="Scan at gate">
          <div className="mx-auto scan-card max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr}
              alt={`QR code for ${pass.token}`}
              className="aspect-square h-auto w-44 max-w-full rounded-lg sm:h-48 sm:w-48"
            />
          </div>
          <p className="mt-4 break-all text-center text-[10px] uppercase tracking-[0.12em] text-muted">
            /rgp/verify/{pass.token}
          </p>
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Return-condition vision verification (optional)">
          <ReturnVerification token={pass.token} />
        </Panel>
      </div>
    </div>
  );
}
