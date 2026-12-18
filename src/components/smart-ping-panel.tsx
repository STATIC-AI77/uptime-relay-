"use client";

import { useEffect, useState } from "react";
import type {
  PingCandidate,
  Unit,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

export function SmartPingPanel({
  crisisId,
  units,
  requestingUnitName,
}: {
  crisisId: string;
  units: Unit[];
  requestingUnitName: string;
}) {
  const { notify } = useToast();
  const [candidates, setCandidates] = useState<PingCandidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [broadcasting, setBroadcasting] = useState(false);
  const [expiresInSeconds, setExpiresInSeconds] = useState(0);

  useEffect(() => {
    let active = true;
    apiClient
      .getPingCandidates(crisisId)
      .then((result) => {
        if (!active) return;
        setCandidates(result.rankedTargets);
        setSelected(result.rankedTargets.slice(0, 2).map((target) => target.unitId));
      })
      .catch((error: unknown) => {
        if (active) {
          notify(error instanceof Error ? error.message : "Unable to rank ping targets.", "error");
        }
      });
    return () => {
      active = false;
    };
  }, [crisisId, notify]);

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
    setBroadcasting(true);
    try {
      const top = candidates.find((candidate) => candidate.unitId === selected[0]);
      const result = await apiClient.broadcastPing(crisisId, {
        targetUnitIds: selected,
        sku: "BRG-6205ZZ",
        tier: 1,
        bountyInr: 218,
        requestingUnitName,
        partName: "Deep groove ball bearing 6205-ZZ",
      });
      setCandidates(result.rankedTargets);
      setExpiresInSeconds(result.expiresInSeconds);
      const at = new Date().toISOString();
      for (const ping of result.pings) {
        const unit = units.find((item) => item.id === ping.targetUnitId);
        if (!unit) continue;
        apiClient.publish({
          v: 1,
          id: ping.id,
          type: "unit.ping",
          at,
          source: apiClient.isMock ? "mock" : "server",
          payload: {
            ping: {
              id: ping.id,
              unitId: unit.id,
              at,
              source: "SYSTEM",
              note: `Smart-routed rank #${result.pings.indexOf(ping) + 1} · ₹${ping.bountyInr} bounty`,
            },
            unit: {
              id: unit.id,
              name: unit.name,
              status: unit.status,
              lastPingAt: at,
            },
          },
        });
      }
      notify(`Broadcast to ${result.pings.length} ranked units · ${top?.unitName ?? "cluster"}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Ping broadcast failed.", "error");
    } finally {
      setBroadcasting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="label">Smart ping routing</p>
          <p className="mt-1 text-[11px] text-ink-soft">
            Ranked by trust, confirmation rate, ETA, and active IST shift.
          </p>
        </div>
        {expiresInSeconds > 0 ? (
          <span className="status-pill border-accent animate-pulse">
            PING WINDOW {expiresInSeconds}s
          </span>
        ) : null}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {candidates.length === 0 ? (
          <p className="empty-state text-xs md:col-span-3">Ranking candidate units…</p>
        ) : (
          candidates.map((candidate, index) => {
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
                <div className="flex items-center justify-between gap-2">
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
                    <p className="mt-1 font-mono text-[11px] font-semibold text-success">{Math.round(candidate.acceptanceScore * 100)}% likely</p>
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
        disabled={broadcasting}
        className="primary-button w-full py-3 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {broadcasting ? "Broadcasting…" : "Broadcast 60s Radar Ping"}
      </button>
    </div>
  );
}
