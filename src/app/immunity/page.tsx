import { ClusterImmunityPanel } from "@/components/cluster-immunity-panel";
import { PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";
import { REPEAT_BREAKDOWNS } from "@/lib/demo-data";

export default async function ImmunityPage() {
  const { records } = await apiClient.getImmunity();
  return (
    <div>
      <PageHeader
        eyebrow="Hingna MIDC cluster"
        title="Immunity & trust"
        description="Repeat breakdown vulnerabilities, co-owned safety stock, and Factory Trust Score leaderboard."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={`Unit immunity (${records.length})`}>
          <div className="space-y-3">
            {records.map((record) => (
              <article key={record.unitId} className="border border-edge bg-black/20 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">{record.unitName}</h3>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-white/35">
                      {record.unitId}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-accent">{record.immunityScore}</span>
                    <StatusPill status={record.tier} />
                  </div>
                </div>
                <ul className="mt-3 space-y-1">
                  {record.reasons.map((reason) => (
                    <li key={reason} className="text-xs text-white/50">
                      — {reason}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </Panel>
        <Panel title="Repeat breakdown SKUs">
          <div className="space-y-2">
            {REPEAT_BREAKDOWNS.map((item) => (
              <div key={item.sku} className="border border-edge bg-black/20 p-3">
                <div className="flex justify-between gap-3">
                  <span className="text-sm text-white">{item.name}</span>
                  <span className="text-sm font-bold text-danger">{item.trend}</span>
                </div>
                <p className="mt-1 text-[11px] text-white/45">
                  {item.incidents} incidents · {item.factories} factories
                </p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="mt-5 panel p-5">
        <ClusterImmunityPanel />
      </div>
    </div>
  );
}
