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
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`Unit immunity (${records.length})`}>
          <div className="space-y-3">
            {records.map((record) => (
              <article key={record.unitId} className="soft-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-bold text-ink">{record.unitName}</h3>
                    <p className="break-all text-[10px] uppercase tracking-[0.12em] text-muted">
                      {record.unitId}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-lg font-bold text-forest">{record.immunityScore}</span>
                    <StatusPill status={record.tier} />
                  </div>
                </div>
                <ul className="mt-3 space-y-1">
                  {record.reasons.map((reason) => (
                    <li key={reason} className="text-xs text-ink-soft">
                      — {reason}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </Panel>
        <Panel title="Repeat breakdown SKUs (reference)">
          <div className="space-y-2">
            {REPEAT_BREAKDOWNS.map((item) => (
              <div key={item.sku} className="soft-card p-3">
                <div className="flex flex-wrap justify-between gap-2 sm:gap-3">
                  <span className="min-w-0 break-words text-sm font-semibold text-ink">{item.name}</span>
                  <span className="shrink-0 text-sm font-bold text-danger">{item.trend}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {item.incidents} incidents · {item.factories} factories
                </p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="mt-6 panel p-4 sm:p-6">
        <ClusterImmunityPanel />
      </div>
    </div>
  );
}
