"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type {
  BroadcastPingRecord,
  PingCandidate,
  Unit,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { patchWorkflowState } from "@/lib/workflow-state";

export function SmartPingPanel({
  crisisId,
  units,
  requestingUnitName,
  defaultSku = "SKF-6205-2RS",
  defaultPartName = "Deep groove ball bearing 6205-2RS",
  defaultTier = 1,
  defaultBountyInr = 218,
  onPingBroadcast,
}: {
  crisisId: string;
  units: Unit[];
  requestingUnitName: string;
  defaultSku?: string;
  defaultPartName?: string;
  defaultTier?: 1 | 2 | 3;
  defaultBountyInr?: number;
  onPingBroadcast?: (pings: BroadcastPingRecord[]) => void;
}) {
  const { notify } = useToast();
  const [candidates, setCandidates] = useState<PingCandidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);
  const [expiresInSeconds, setExpiresInSeconds] = useState(0);
  const [sentPings, setSentPings] = useState<BroadcastPingRecord[]>([]);
  const [skuOverride, setSkuOverride] = useState<string | null>(null);
  const [bountyOverride, setBountyOverride] = useState<string | null>(null);
  const [tierOverride, setTierOverride] = useState<1 | 2 | 3 | null>(null);
  const sku = skuOverride ?? defaultSku;
  const bountyInr = bountyOverride ?? String(defaultBountyInr);
  const tier = tierOverride ?? defaultTier;
  const setSku = setSkuOverride;
  const setBountyInr = setBountyOverride;
  const setTier = setTierOverride;

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.getPingCandidates(crisisId);
      setCandidates(result.rankedTargets);
      setSelected(result.rankedTargets.slice(0, 2).map((target) => target.unitId));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to rank ping targets.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [crisisId]);

  useEffect(() => {
    let active = true;
    apiClient
      .getPingCandidates(crisisId)
      .then((result) => {
        if (!active) return;
        setCandidates(result.rankedTargets);
        setSelected(result.rankedTargets.slice(0, 2).map((target) => target.unitId));
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to rank ping targets.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [crisisId]);

  function toggle(unitId: string) {
    setSelected((current) =>
      current.includes(unitId)
        ? current.filter((item) => item !== unitId)
        : [...current, unitId],
    );
  }

  async function broadcast() {
    if (selected.length === 0) {
      notify("Select at least one matched unit.", "error");
      return;
    }
    const numericBounty = Number(bountyInr);
    if (!Number.isFinite(numericBounty) || numericBounty < 0) {
      notify("Enter a valid bounty amount.", "error");
      return;
    }
    setBroadcasting(true);
    try {
      const top = candidates.find((candidate) => candidate.unitId === selected[0]);
      const result = await apiClient.broadcastPing(crisisId, {
        targetUnitIds: selected,
        sku: sku.trim() || "SKF-6205-2RS",
        tier,
        bountyInr: numericBounty,
        requestingUnitName,
        partName: defaultPartName,
      });
      setCandidates(result.rankedTargets);
      setSentPings(result.pings);
      setExpiresInSeconds(result.expiresInSeconds);
      onPingBroadcast?.(result.pings);
      if (result.pings[0]) {
        patchWorkflowState({
          crisisId,
          lastPingId: result.pings[0].id,
          lenderUnitId: result.pings[0].targetUnitId,
          sku: result.pings[0].sku,
          bountyInr: result.pings[0].bountyInr,
          tier,
        });
      }
      const at = new Date().toISOString();
      for (const ping of result.pings) {
        const unit = units.find((item) => item.id === ping.targetUnitId);
        apiClient.publish({
          v: 1,
          id: ping.id,
          type: "unit.ping",
          at,
          source: apiClient.isMock ? "mock" : "server",
          payload: {
            ping: {
              id: ping.id,
              unitId: ping.targetUnitId,
              at,
              source: "SYSTEM",
              note: `${sku} · ₹${ping.bountyInr} bounty`,
            },
            unit: {
              id: ping.targetUnitId,
              name:
                unit?.name ??
                candidates.find((c) => c.unitId === ping.targetUnitId)?.unitName ??
                ping.targetUnitId,
              status: unit?.status ?? "ONLINE",
              lastPingAt: at,
            },
          },
        });
      }
      notify(
        `Broadcast to ${result.pings.length} ranked unit${result.pings.length === 1 ? "" : "s"} · ${top?.unitName ?? "cluster"}`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ping broadcast failed.", "error");
    } finally {
      setBroadcasting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="label">Smart ping routing</p>
          <p className="mt-1 break-all text-[11px] text-ink-soft sm:break-normal">
            Ranked via <code className="font-mono text-[10px]">GET /api/crisis/{crisisId}/ping-candidates</code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {expiresInSeconds > 0 ? (
            <span className="status-pill border-accent animate-pulse">
              PING WINDOW {expiresInSeconds}s
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void loadCandidates()}
            disabled={loading}
            className="secondary-button px-3 py-1.5 text-[10px]"
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">SKU</span>
          <input
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            className="control mt-1.5 w-full px-3 py-2 text-xs"
          />
        </label>
        <label className="block">
          <span className="label">Bounty (INR)</span>
          <input
            type="number"
            min={0}
            step={50}
            value={bountyInr}
            onChange={(event) => setBountyInr(event.target.value)}
            className="control mt-1.5 w-full px-3 py-2 text-xs"
          />
        </label>
        <label className="block">
          <span className="label">Tier</span>
          <select
            value={tier}
            onChange={(event) => setTier(Number(event.target.value) as 1 | 2 | 3)}
            className="control mt-1.5 w-full px-3 py-2 text-xs"
          >
            <option value={1}>Tier 1 · Exact Match</option>
            <option value={2}>Tier 2 · Equivalent</option>
            <option value={3}>Tier 3 · Fabrication</option>
          </select>
        </label>
      </div>

      {error ? (
        <div className="soft-card border-danger flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs text-danger">{error}</p>
          <button
            type="button"
            onClick={() => void loadCandidates()}
            className="secondary-button border-danger/40 px-3 py-1.5 text-[10px] text-danger"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="empty-state text-xs md:col-span-2 lg:col-span-3">Ranking candidate units…</p>
        ) : candidates.length === 0 ? (
          <p className="empty-state text-xs md:col-span-2 lg:col-span-3">
            No candidate units returned for this crisis ID.
          </p>
        ) : (
          candidates.slice(0, 6).map((candidate, index) => {
            const active = selected.includes(candidate.unitId);
            return (
              <button
                key={candidate.unitId}
                type="button"
                onClick={() => toggle(candidate.unitId)}
                className={`soft-card p-4 text-left transition ${
                  active
                    ? "border-accent outline-2 outline-offset-1 outline-forest-soft/40"
                    : "soft-card-hover"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`chip ${index === 0 ? "chip-active" : ""}`}>
                    #{index + 1} {index === 0 ? "Top Pick" : "Ranked"}
                  </span>
                  <span className={`status-pill ${active ? "border-success" : "border-edge"}`}>
                    {active ? "SELECTED" : "SELECT"}
                  </span>
                </div>
                <p className="mt-4 text-sm font-semibold text-ink">{candidate.unitName}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-edge pt-3 text-[11px]">
                  <div>
                    <p className="label">Acceptance</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-success">
                      {Math.round(candidate.acceptanceScore * 100)}% likely
                    </p>
                  </div>
                  <div>
                    <p className="label">Response</p>
                    <p className="value mt-1">~{candidate.estimatedResponseMinutes} min</p>
                  </div>
                </div>
                <p className="mt-3 text-[10px] leading-relaxed text-muted" title={candidate.reason}>
                  {candidate.reason}
                </p>
              </button>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={() => void broadcast()}
        disabled={broadcasting || selected.length === 0}
        className="primary-button w-full py-3 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {broadcasting ? "Broadcasting…" : `Broadcast 60s Radar Ping (${selected.length} selected)`}
      </button>

      {sentPings.length > 0 ? (
        <div className="space-y-2">
          <p className="label">Sent pings ({sentPings.length})</p>
          {sentPings.map((ping) => (
            <div
              key={ping.id}
              className="soft-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[11px]"
            >
              <div className="min-w-0">
                <p className="break-all font-mono font-semibold text-ink">{ping.id}</p>
                <p className="break-words text-[10px] text-muted">
                  Target: {ping.targetUnitId} · {ping.sku} · ₹{ping.bountyInr} · {ping.status}
                </p>
              </div>
              <Link
                href={`/storekeeper/${encodeURIComponent(ping.targetUnitId)}?pingId=${encodeURIComponent(ping.id)}&crisisId=${encodeURIComponent(crisisId)}&sku=${encodeURIComponent(ping.sku)}&bounty=${ping.bountyInr}`}
                className="secondary-button w-full px-3 py-2 text-[10px] sm:w-auto sm:py-1.5"
              >
                Respond as storekeeper →
              </Link>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
