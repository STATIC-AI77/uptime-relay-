import { Panel, PageHeader, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default async function CrisisPage() {
  const { crises, units } = await apiClient.getCrises();
  return (
    <div>
      <PageHeader
        eyebrow="Command view"
        title="Crisis board"
        description="Active incidents and unit health snapshots. Data comes from the shared relay client."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={`Incidents (${crises.length})`}>
          <div className="space-y-3">
            {crises.map((crisis) => (
              <article key={crisis.id} className="border border-edge bg-black/20 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-white">{crisis.title}</h3>
                  <StatusPill status={crisis.severity} />
                </div>
                <p className="mt-2 text-xs text-white/50">{crisis.summary}</p>
                <p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-white/35">
                  {crisis.status} / {crisis.affectedUnitIds.length} units affected
                </p>
              </article>
            ))}
          </div>
        </Panel>
        <Panel title={`Units (${units.length})`}>
          <div className="space-y-2">
            {units.map((unit) => (
              <div
                key={unit.id}
                className="flex items-center justify-between border border-edge bg-black/20 px-4 py-3"
              >
                <div>
                  <p className="text-sm text-white">{unit.name}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-white/35">
                    {unit.id}
                  </p>
                </div>
                <StatusPill status={unit.status} />
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
