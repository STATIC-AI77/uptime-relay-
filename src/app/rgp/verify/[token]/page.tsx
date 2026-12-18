import { Field, PageHeader, Panel } from "@/components/ui";
import { apiClient } from "@/lib/api";
import { FACTORY_A } from "@/lib/demo-data";

export function generateStaticParams() {
  return [{ token: "RGP-DEMO-7F3A" }];
}

export default async function VerifyRgpPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { token: pass, unit } = await apiClient.getRgp(token);
  const item = pass.authorizedItems[0];
  const clearedAt = pass.issuedAt;
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader
        eyebrow="Gate security verification"
        title={`Pass ${pass.token}`}
        description="Scan result for MIDC exit clearance."
      />
      <Panel title="Verification result">
        <div className="border-2 border-success bg-success/10 px-4 py-6 text-center">
          <p className="text-lg font-bold uppercase tracking-[0.12em] text-success">
            Verified — Cleared for MIDC Exit
          </p>
        </div>
        <div className="mt-5">
          <Field label="Part SKU" value={item?.sku ?? "—"} />
          <Field label="Part" value={item?.name ?? "—"} />
          <Field label="Quantity" value={`${item?.quantity ?? 0} ${item?.unit ?? ""}`} />
          <Field label="Factory A GSTIN" value={FACTORY_A.gstin} />
          <Field label="Collecting unit" value={unit?.name ?? pass.unitId} />
          <Field label="Clearance timestamp" value={new Date(clearedAt).toLocaleString()} />
        </div>
      </Panel>
    </div>
  );
}
