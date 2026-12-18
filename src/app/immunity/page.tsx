import { PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default async function ImmunityPage() {
  const { records } = await apiClient.getImmunity();
  return (
    <div>
      <PageHeader
        eyebrow="Resilience"
        title="Immunity"
        description="Per-unit immunity tier derived from ping freshness and inventory snapshots."
      />
      <Panel title={`Units (${records.length})`}>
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
    </div>
  );
}
