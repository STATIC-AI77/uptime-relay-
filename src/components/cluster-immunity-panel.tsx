"use client";

import { useEffect, useState } from "react";
import type {
  ClusterPool,
  ClusterPoolRecommendation,
  TrustScore,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

function inr(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function ClusterImmunityPanel() {
  const { notify } = useToast();
  const [pools, setPools] = useState<ClusterPool[]>([]);
  const [recommendations, setRecommendations] = useState<ClusterPoolRecommendation[]>([]);
  const [leaderboard, setLeaderboard] = useState<TrustScore[]>([]);
  const [activating, setActivating] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .getClusterImmunity("HINGNA_MIDC")
      .then((result) => {
        if (!active) return;
        setPools(result.pools);
        setRecommendations(result.recommendations);
        setLeaderboard(result.leaderboard);
      })
      .catch((error: unknown) => {
        notify(error instanceof Error ? error.message : "Unable to load cluster immunity.", "error");
      });
    return () => {
      active = false;
    };
  }, [notify]);

  async function activate(recommendation: ClusterPoolRecommendation) {
    setActivating(recommendation.sku);
    try {
      const result = await apiClient.createClusterPool({
        zone: recommendation.zone,
        sku: recommendation.sku,
        partName: recommendation.partName,
        category: recommendation.category,
        affectedUnitsCount: recommendation.affectedUnitsCount,
        breakdownsLast90Days: recommendation.predictedBreakdownsNext90Days,
        unitCostInr: recommendation.estimatedUnitCostInr,
        perUnitContributionInr: recommendation.perUnitContributionInr,
        anchorDealerUnitId: recommendation.anchorDealerUnitId,
        anchorDealerName: recommendation.anchorDealerName,
        estimatedDispatchMinutes: 20,
      });
      setPools((current) => [result.pool, ...current]);
      setRecommendations((current) => current.filter((item) => item.sku !== recommendation.sku));
      notify(`${recommendation.sku} co-owned pool activated`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Pool activation failed.", "error");
    } finally {
      setActivating("");
    }
  }

  return (
    <div className="space-y-7">
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="label">Active co-owned safety stock pools</h3>
          <span className="chip">{pools.length} active</span>
        </div>
        <div className="space-y-3">
          {pools.length === 0 ? (
            <div className="empty-state text-xs">Loading active pools…</div>
          ) : (
            pools.map((pool) => (
              <article key={pool.id} className="soft-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-base font-bold tracking-[-0.02em] text-ink">{pool.partName}</h4>
                    <p className="mt-1 text-[11px] leading-5 text-muted">
                      {pool.sku} · {pool.affectedUnitsCount} factories · {pool.breakdownsLast90Days} breakdowns/90d
                    </p>
                  </div>
                  <span className="status-pill border-success text-success">ACTIVE</span>
                </div>
                <div className="mt-4 grid gap-3 text-[11px] sm:grid-cols-3">
                  <div className="metric-card">
                    <p className="label">Unit cost</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">{inr(pool.unitCostInr)}</p>
                  </div>
                  <div className="metric-card border-purple/20 bg-lavender/40">
                    <p className="label text-purple">Per factory</p>
                    <p className="mt-1.5 text-sm font-semibold text-purple-rich">{inr(pool.perUnitContributionInr)}</p>
                  </div>
                  <div className="metric-card">
                    <p className="label">Anchor dealer</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink-soft">{pool.anchorDealerName}</p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="label">AI-recommended safety-stock pools</h3>
          <span className="chip purple-badge">
            {recommendations.length} recommendations
          </span>
        </div>
        <div className="mt-4 space-y-3">
          {recommendations.length === 0 ? (
            <div className="empty-state text-xs">No pending recommendations.</div>
          ) : (
            recommendations.map((recommendation) => (
              <article key={recommendation.sku} className="soft-card border-warning/35 bg-gradient-to-b from-warning-soft/60 to-paper-bright p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-base font-bold tracking-[-0.02em] text-ink">{recommendation.partName}</h4>
                    <p className="mt-1 text-[11px] leading-5 text-muted">
                      {recommendation.sku} · {recommendation.category}
                    </p>
                  </div>
                  <span className="status-pill border-warning text-warning">AI PREDICTED</span>
                </div>
                <div className="mt-4 grid gap-3 text-[11px] sm:grid-cols-3">
                  <div className="metric-card bg-paper-bright/80">
                    <p className="label">Recommended qty</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">{recommendation.recommendedQty} units</p>
                  </div>
                  <div className="metric-card bg-paper-bright/80">
                    <p className="label">Affected factories</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">{recommendation.affectedUnitsCount}</p>
                  </div>
                  <div className="metric-card border-danger/20 bg-danger-soft/60">
                    <p className="label text-danger">Next 90 days</p>
                    <p className="mt-1.5 text-sm font-semibold text-danger">
                      {recommendation.predictedBreakdownsNext90Days} breakdowns
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-[12px] leading-6 text-ink-soft">
                  {recommendation.rationale}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-edge/80 pt-4">
                  <p className="text-[11px] leading-5 text-muted">
                    <span className="font-semibold text-ink">{inr(recommendation.perUnitContributionInr)}</span> / factory vs{" "}
                    <span className="font-semibold text-ink">{inr(recommendation.estimatedUnitCostInr)}</span> / unit · {recommendation.anchorDealerName}
                  </p>
                  <button
                    type="button"
                    onClick={() => void activate(recommendation)}
                    disabled={activating === recommendation.sku}
                    className="primary-button px-4 py-2.5 text-[10px] disabled:opacity-45"
                  >
                    {activating === recommendation.sku ? "Activating…" : "Activate Co-Owned Pool"}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
      {leaderboard.length > 0 ? (
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="label">Factory Trust Score leaderboard</h3>
            <span className="chip">Live ranking</span>
          </div>
          <div className="space-y-3">
            {leaderboard.map((entry, index) => (
              <div key={entry.factory} className="soft-card flex items-center gap-4 p-4">
                <span className="grid h-9 w-9 place-items-center rounded-full border border-edge bg-paper-bright text-xs font-bold text-muted">
                  #{index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-semibold text-ink">{entry.factory}</span>
                    <span className="text-sm font-bold text-forest-main">{entry.score}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-edge/70">
                    <div className="h-full rounded-full bg-forest-main" style={{ width: `${entry.score}%` }} />
                  </div>
                  <p className="mt-2 text-[10px] uppercase tracking-[0.08em] text-muted">
                    {entry.fulfilled} fulfilled · {entry.avgResponseMinutes}m avg response
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
