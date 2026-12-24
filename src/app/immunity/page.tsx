import { ClusterImmunityPanel } from "@/components/cluster-immunity-panel";
import { PageHeader, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";
import { REPEAT_BREAKDOWNS } from "@/lib/demo-data";

export default async function ImmunityPage() {
  const { records = [] } = await apiClient.getImmunity();

  const sortedRecords = [...records].sort(
    (a, b) => (b.immunityScore ?? 0) - (a.immunityScore ?? 0),
  );
  const avgScore =
    sortedRecords.length > 0
      ? Math.round(
          sortedRecords.reduce((sum, r) => sum + (r.immunityScore ?? 0), 0) /
            sortedRecords.length,
        )
      : 0;
  const goldCount = sortedRecords.filter((r) => r.tier === "GOLD").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hingna MIDC cluster"
        title="Immunity & Safety Stock"
        description="See which factories are ready for sudden breakdowns, which parts fail most often, and how nearby units split the cost of shared spare-part pools."
      />

      {/* Plain-English overview + KPI strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="soft-card p-4 sm:p-5">
          <p className="label">Factories tracked</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.03em] text-ink">
            {sortedRecords.length}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Ranked by swap reliability &amp; readiness
          </p>
        </div>
        <div className="soft-card p-4 sm:p-5">
          <p className="label">Cluster avg. score</p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-3xl font-bold tracking-[-0.03em] text-forest-main">
              {avgScore}
            </p>
            <span className="text-xs text-muted">/ 100</span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-edge/70">
            <div
              className="h-full rounded-full bg-forest-main"
              style={{ width: `${Math.max(0, Math.min(100, avgScore))}%` }}
            />
          </div>
        </div>
        <div className="soft-card p-4 sm:p-5">
          <p className="label">Gold-tier units</p>
          <p className="mt-2 text-3xl font-bold tracking-[-0.03em] text-ink">
            {goldCount}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            GOLD 90+ · SILVER 75–89 · BRONZE 50–74
          </p>
        </div>
      </div>

      {/* How it works strip */}
      <div className="soft-card grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <div>
          <p className="label text-purple">1. Spot repeat failures</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Find the bearings, belts, and sensors that keep shutting down multiple factories.
          </p>
        </div>
        <div>
          <p className="label text-purple">2. Co-own shared stock</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Split the purchase cost across nearby units instead of every factory buying its own backup.
          </p>
        </div>
        <div>
          <p className="label text-purple">3. Dispatch in ~20 min</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Keep pooled spares at an anchor dealer inside the MIDC zone so nobody waits 72 hours.
          </p>
        </div>
      </div>

      {/* Core cluster pools & trust leaderboard */}
      <section className="panel p-4 sm:p-6">
        <div className="mb-5 border-b border-edge pb-3">
          <h2 className="panel-title">Shared safety-stock pools &amp; trust ranking</h2>
          <p className="mt-1 text-xs text-muted">
            Pick a MIDC zone to inspect active shared pools, activate AI-recommended pools, and compare factory trust scores.
          </p>
        </div>
        <ClusterImmunityPanel />
      </section>

      {/* Secondary breakdown: per-unit scores + repeat failure SKUs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`Factory readiness scores (${sortedRecords.length})`}>
          {sortedRecords.length === 0 ? (
            <div className="empty-state text-xs">
              No immunity records returned by the backend yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedRecords.map((record, index) => {
                const score = Math.max(0, Math.min(100, record.immunityScore ?? 0));
                const reasons = record.reasons ?? [];
                return (
                  <article key={record.unitId} className="soft-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-edge bg-paper-bright text-[11px] font-bold text-muted">
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-ink">
                            {record.unitName}
                          </h3>
                          <p className="truncate font-mono text-[10px] text-muted">
                            {record.unitId}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-base font-bold text-forest-main">
                          {score}
                        </span>
                        <StatusPill status={record.tier} />
                      </div>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-edge/70">
                      <div
                        className="h-full rounded-full bg-forest-main"
                        style={{ width: `${score}%` }}
                      />
                    </div>
                    {reasons.length > 0 ? (
                      <ul className="mt-3 space-y-1">
                        {reasons.map((reason) => (
                          <li key={reason} className="text-[11px] text-ink-soft">
                            — {reason}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2.5 text-[11px] text-muted">
                        Scored from live swap &amp; response history.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel title="Most common repeat failures">
          <p className="mb-4 text-xs text-muted">
            Parts that have broken down repeatedly across the cluster — top candidates for co-owned backup stock.
          </p>
          <div className="space-y-2.5">
            {REPEAT_BREAKDOWNS.map((item) => (
              <div key={item.sku} className="soft-card p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block break-words text-sm font-semibold text-ink">
                      {item.name}
                    </span>
                    <span className="mt-0.5 inline-block font-mono text-[10px] text-muted">
                      {item.sku}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full border border-danger/25 bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold text-danger">
                    {item.trend}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-ink-soft">
                  <span className="font-semibold text-ink">{item.incidents}</span> breakdowns across{" "}
                  <span className="font-semibold text-ink">{item.factories}</span> factories
                </p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
