"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ClusterPool,
  ClusterPoolRecommendation,
  ClusterZone,
  TrustScore,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

const ZONES: ClusterZone[] = ["HINGNA_MIDC", "BUTIBORI_MIDC", "MIHAN"];

function inr(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function ClusterImmunityPanel() {
  const { notify } = useToast();
  const [zone, setZone] = useState<ClusterZone>("HINGNA_MIDC");
  const [pools, setPools] = useState<ClusterPool[]>([]);
  const [recommendations, setRecommendations] = useState<ClusterPoolRecommendation[]>([]);
  const [leaderboard, setLeaderboard] = useState<TrustScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activating, setActivating] = useState("");

  const loadZone = useCallback(async (selectedZone: ClusterZone) => {
    setLoading(true);
    setError(null);
    try {
      const [immunityRes, recsRes] = await Promise.all([
        apiClient.getClusterImmunity(selectedZone),
        apiClient.getClusterRecommendations(selectedZone).catch(() => null),
      ]);
      setPools(immunityRes.pools ?? []);
      setRecommendations(
        recsRes?.recommendations ?? immunityRes.recommendations ?? [],
      );
      setLeaderboard(immunityRes.leaderboard ?? []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to load cluster immunity.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getClusterImmunity(zone),
      apiClient.getClusterRecommendations(zone).catch(() => null),
    ])
      .then(([immunityRes, recsRes]) => {
        if (!active) return;
        setPools(immunityRes.pools ?? []);
        setRecommendations(
          recsRes?.recommendations ?? immunityRes.recommendations ?? [],
        );
        setLeaderboard(immunityRes.leaderboard ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load cluster immunity.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [zone]);

  async function activate(recommendation: ClusterPoolRecommendation) {
    setActivating(recommendation.sku);
    try {
      const result = await apiClient.createClusterPool({
        zone: (recommendation.zone as ClusterZone) || zone,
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
      setRecommendations((current) =>
        current.filter((item) => item.sku !== recommendation.sku),
      );
      notify(`${recommendation.sku} co-owned pool activated`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Pool activation failed.", "error");
    } finally {
      setActivating("");
    }
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label mr-1">MIDC Zone</span>
          {ZONES.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZone(z)}
              className={`chip transition ${zone === z ? "chip-active" : "hover:border-forest-soft"}`}
            >
              {z.replace(/_/g, " ")}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadZone(zone)}
          disabled={loading}
          className="secondary-button px-3 py-1.5 text-[10px]"
        >
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {error ? (
        <div className="soft-card border-danger flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs text-danger">{error}</p>
          <button
            type="button"
            onClick={() => void loadZone(zone)}
            className="secondary-button border-danger/40 px-3 py-1.5 text-[10px] text-danger"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="label">Active co-owned safety stock pools</h3>
          <span className="chip">{pools.length} active</span>
        </div>
        <div className="space-y-3">
          {loading ? (
            <div className="soft-card h-28 animate-pulse bg-paper/70" />
          ) : pools.length === 0 ? (
            <div className="empty-state text-xs">
              No active co-owned pools in {zone.replace(/_/g, " ")} yet.
            </div>
          ) : (
            pools.map((pool) => (
              <article key={pool.id} className="soft-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-base font-bold tracking-[-0.02em] text-ink">
                      {pool.partName}
                    </h4>
                    <p className="mt-1 break-all text-[11px] leading-5 text-muted">
                      {pool.sku} · {pool.affectedUnitsCount} factories ·{" "}
                      {pool.breakdownsLast90Days} breakdowns/90d
                    </p>
                  </div>
                  <span className="status-pill border-success text-success">
                    {pool.isActive ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-[11px] lg:grid-cols-4">
                  <div className="metric-card">
                    <p className="label">Unit cost</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">
                      {inr(pool.unitCostInr)}
                    </p>
                  </div>
                  <div className="metric-card border-purple/20 bg-lavender/40">
                    <p className="label text-purple">Per factory</p>
                    <p className="mt-1.5 text-sm font-semibold text-purple-rich">
                      {inr(pool.perUnitContributionInr)}
                    </p>
                  </div>
                  <div className="metric-card">
                    <p className="label">Anchor dealer</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink-soft">
                      {pool.anchorDealerName}
                    </p>
                  </div>
                  <div className="metric-card">
                    <p className="label">Est. dispatch</p>
                    <p className="mt-1.5 text-sm font-semibold text-forest-deep">
                      {pool.estimatedDispatchMinutes} min
                    </p>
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
          <span className="chip purple-badge">{recommendations.length} recommendations</span>
        </div>
        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="soft-card h-28 animate-pulse bg-paper/70" />
          ) : recommendations.length === 0 ? (
            <div className="empty-state text-xs">
              No pending recommendations in {zone.replace(/_/g, " ")}.
            </div>
          ) : (
            recommendations.map((recommendation) => (
              <article
                key={recommendation.sku}
                className="soft-card border-warning/35 bg-gradient-to-b from-warning-soft/60 to-paper-bright p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-base font-bold tracking-[-0.02em] text-ink">
                      {recommendation.partName}
                    </h4>
                    <p className="mt-1 break-all text-[11px] leading-5 text-muted">
                      {recommendation.sku} · {recommendation.category.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span className="status-pill border-warning text-warning">AI PREDICTED</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-[11px] sm:grid-cols-3">
                  <div className="metric-card bg-paper-bright/80">
                    <p className="label">Recommended qty</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">
                      {recommendation.recommendedQty} units
                    </p>
                  </div>
                  <div className="metric-card bg-paper-bright/80">
                    <p className="label">Affected factories</p>
                    <p className="mt-1.5 text-sm font-semibold text-ink">
                      {recommendation.affectedUnitsCount}
                    </p>
                  </div>
                  <div className="metric-card col-span-2 border-danger/20 bg-danger-soft/60 sm:col-span-1">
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
                    <span className="font-semibold text-ink">
                      {inr(recommendation.perUnitContributionInr)}
                    </span>{" "}
                    / factory vs{" "}
                    <span className="font-semibold text-ink">
                      {inr(recommendation.estimatedUnitCostInr)}
                    </span>{" "}
                    / unit · {recommendation.anchorDealerName}
                  </p>
                  <button
                    type="button"
                    onClick={() => void activate(recommendation)}
                    disabled={activating === recommendation.sku}
                    className="primary-button w-full px-4 py-2.5 text-[10px] disabled:opacity-45 sm:w-auto"
                  >
                    {activating === recommendation.sku
                      ? "Activating…"
                      : "Activate Co-Owned Pool"}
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
            <span className="chip">{apiClient.isMock ? "Mock" : "Live ranking"}</span>
          </div>
          <div className="space-y-3">
            {leaderboard.map((entry, index) => {
              const name = entry.unitName ?? entry.factory ?? `Unit ${index + 1}`;
              const key = entry.unitId ?? entry.factory ?? `leader-${index}`;
              const score = entry.trustScore ?? entry.score ?? 0;
              const completed = entry.swapsCompleted ?? entry.fulfilled ?? 0;
              const subtitleParts: string[] = [];
              if (entry.type) subtitleParts.push(entry.type.replace(/_/g, " "));
              subtitleParts.push(`${completed} swaps completed`);
              if (typeof entry.avgResponseMinutes === "number") {
                subtitleParts.push(`${entry.avgResponseMinutes}m avg response`);
              }
              return (
                <div key={key} className="soft-card flex items-center gap-4 p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-edge bg-paper-bright text-xs font-bold text-muted">
                    #{index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-semibold text-ink">{name}</span>
                      <span className="text-sm font-bold text-forest-main">{score}</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-edge/70">
                      <div
                        className="h-full rounded-full bg-forest-main"
                        style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[10px] uppercase tracking-[0.08em] text-muted">
                      {subtitleParts.join(" · ")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
