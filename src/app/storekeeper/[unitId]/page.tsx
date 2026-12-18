export function generateStaticParams() {
  return [{ unitId: "unit-north-01" }, { unitId: "unit-south-02" }, { unitId: "unit-east-03" }];
}

import { Field, PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default async function StorekeeperPage({
  params,
}: {
  params: Promise<{ unitId: string }>;
}) {
  const { unitId } = await params;
  const { unit, recentPings, activeCrises } = await apiClient.getStorekeeper(unitId);
  return (
    <div>
      <PageHeader
        eyebrow={`Storekeeper / ${unit.id}`}
        title={unit.name}
        description="Inventory, latest pings, and active crises for this unit."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Unit state">
          <Field label="Status" value={<StatusPill status={unit.status} />} />
          <Field label="Storekeeper" value={unit.storekeeperName ?? "Unassigned"} />
          <Field
            label="Last ping"
            value={unit.lastPingAt ? new Date(unit.lastPingAt).toLocaleString() : "—"}
          />
          <div className="mt-4 space-y-2">
            {(unit.supplies ?? []).map((item) => (
              <div key={item.sku} className="flex justify-between border border-edge px-3 py-2 text-xs">
                <span className="text-white/70">{item.name}</span>
                <span className="text-accent">
                  {item.quantity} {item.unit}
                </span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Recent pings">
          {recentPings.length === 0 ? (
            <p className="text-xs text-white/40">No pings recorded.</p>
          ) : (
            <div className="space-y-2">
              {recentPings.map((ping) => (
                <div key={ping.id} className="flex justify-between border-b border-edge/60 py-2 text-xs">
                  <span className="text-white/70">{new Date(ping.at).toLocaleTimeString()}</span>
                  <span className="text-accent">{ping.latencyMs ?? "—"} ms</span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-[10px] uppercase tracking-[0.14em] text-white/35">
            Active crises: {activeCrises.map((crisis) => crisis.title).join(", ") || "none"}
          </p>
        </Panel>
      </div>
    </div>
  );
}
