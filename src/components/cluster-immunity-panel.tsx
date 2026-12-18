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
    <div className="space-y-6">
      <section>
        <h3 className="label mb-3">Active co-owned safety stock pools</h3>
        <div className="space-y-3">
          {pools.length === 0 ? (
            <p className="text-xs text-white/35">Loading active pools…</p>
          ) : (
            pools.map((pool) => (
              <article key={pool.id} className="border border-edge bg-black/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{pool.partName}</h4>
                    <p className="text-[11px] text-white/45">
                      {pool.sku} · {pool.affectedUnitsCount} factories · {pool.breakdownsLast90Days} breakdowns/90d
                    </p>
                  </div>
                  <span className="status-pill border-success text-success">ACTIVE</span>
                </div>
                <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-3">
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Unit cost</p>
                    <p className="mt-0.5 text-white">{inr(pool.unitCostInr)}</p>
                  </div>
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Per factory</p>
                    <p className="mt-0.5 text-accent">{inr(pool.perUnitContributionInr)}</p>
                  </div>
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Anchor dealer</p>
                    <p className="mt-0.5 text-white/65">{pool.anchorDealerName}</p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="label">AI-recommended safety-stock pools</h3>
          <span className="text-[10px] uppercase tracking-[0.12em] text-accent">
            {recommendations.length} recommendations
          </span>
        </div>
        <div className="mt-3 space-y-3">
          {recommendations.length === 0 ? (
            <p className="text-xs text-white/35">No pending recommendations.</p>
          ) : (
            recommendations.map((recommendation) => (
              <article key={recommendation.sku} className="border border-accent/40 bg-accent/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{recommendation.partName}</h4>
                    <p className="text-[11px] text-white/45">
                      {recommendation.sku} · {recommendation.category}
                    </p>
                  </div>
                  <span className="status-pill border-warning text-warning">AI PREDICTED</span>
                </div>
                <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-3">
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Recommended qty</p>
                    <p className="mt-0.5 text-white">{recommendation.recommendedQty} units</p>
                  </div>
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Affected factories</p>
                    <p className="mt-0.5 text-white">{recommendation.affectedUnitsCount}</p>
                  </div>
                  <div className="border border-edge px-3 py-2">
                    <p className="label">Next 90 days</p>
                    <p className="mt-0.5 text-danger">
                      {recommendation.predictedBreakdownsNext90Days} breakdowns
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-white/55">
                  {recommendation.rationale}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-white/45">
                    {inr(recommendation.perUnitContributionInr)} / factory vs{" "}
                    {inr(recommendation.estimatedUnitCostInr)} / unit · {recommendation.anchorDealerName}
                  </p>
                  <button
                    type="button"
                    onClick={() => void activate(recommendation)}
                    disabled={activating === recommendation.sku}
                    className="border border-accent bg-accent px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-black disabled:opacity-40"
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
          <h3 className="label mb-3">Factory Trust Score leaderboard</h3>
          <div className="space-y-2">
            {leaderboard.map((entry, index) => (
              <div key={entry.factory} className="flex items-center gap-3 border border-edge bg-black/20 p-3">
                <span className="w-6 text-xs text-white/30">#{index + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-sm text-white">{entry.factory}</span>
                    <span className="text-sm font-bold text-accent">{entry.score}</span>
                  </div>
                  <div className="mt-2 h-1 bg-white/10">
                    <div className="h-full bg-accent" style={{ width: `${entry.score}%` }} />
                  </div>
                  <p className="mt-1 text-[10px] text-white/35">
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
