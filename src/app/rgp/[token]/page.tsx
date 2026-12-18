export function generateStaticParams() {
  return [{ token: "RGP-DEMO-7F3A" }];
}

import { Field, PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default async function RgpPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { token: pass, unit } = await apiClient.getRgp(token);
  return (
    <div>
      <PageHeader
        eyebrow="Relief goods pass"
        title={pass.token}
        description="Authorization check for a single-use relief goods pickup token."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Pass">
          <Field label="Status" value={<StatusPill status={pass.status} />} />
          <Field label="Recipient" value={pass.recipientName} />
          <Field label="Unit" value={unit?.name ?? pass.unitId} />
          <Field label="Expires" value={new Date(pass.expiresAt).toLocaleString()} />
          <Field
            label="Redeemed"
            value={pass.redeemedAt ? new Date(pass.redeemedAt).toLocaleString() : "No"}
          />
        </Panel>
        <Panel title="Authorized items">
          {pass.authorizedItems.map((item) => (
            <div key={item.sku} className="flex justify-between border border-edge px-3 py-2 text-xs">
              <span className="text-white/70">{item.name}</span>
              <span className="text-accent">
                {item.quantity} {item.unit}
              </span>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
