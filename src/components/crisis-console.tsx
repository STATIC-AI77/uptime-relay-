"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  type UptimeEvent,
  isUptimeEvent,
} from "../../contract/events";
import type { Crisis, Unit } from "../../contract/types";
import { apiClient } from "@/lib/api";
import {
  FACTORY_A,
  activeCrisisFor,
  unitDistanceKm,
} from "@/lib/demo-data";
import { readWorkflowState } from "@/lib/workflow-state";
import { AiCrisisSearch } from "@/components/ai-crisis-search";
import { BurnCounter } from "@/components/burn-counter";
import { EquivalenceWorkbench } from "@/components/equivalence-workbench";
import { useOrg } from "@/components/org-provider";
import { RadarMap } from "@/components/radar-map";
import { SmartPingPanel } from "@/components/smart-ping-panel";
import { SwapConsole } from "@/components/swap-console";

interface Confirmation {
  unitId: string;
  unitName: string;
  photoUrl: string;
  at: string;
}

export function CrisisConsole({
  crises,
  units,
}: {
  crises: Crisis[];
  units: Unit[];
}) {
  const { org } = useOrg();
  const [events, setEvents] = useState<UptimeEvent[]>([]);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [hourlyCost, setHourlyCost] = useState(25000);
  const [activeCrisisId, setActiveCrisisId] = useState<string>(
    crises.find((crisis) => crisis.status === "ACTIVE")?.id ?? crises[0]?.id ?? "crisis-flood-01",
  );
  const [selectedSku, setSelectedSku] = useState("SKF-6205-2RS");
  const [selectedPartName, setSelectedPartName] = useState("Deep groove ball bearing 6205-2RS");
  const [selectedTier, setSelectedTier] = useState<1 | 2 | 3>(1);
  const [selectedBounty, setSelectedBounty] = useState(218);
  const [selectedMrp, setSelectedMrp] = useState(1450);
  const [selectedLenderUnitId, setSelectedLenderUnitId] = useState<string | undefined>(undefined);
  const [lastPingId, setLastPingId] = useState<string | undefined>(undefined);
  const [activeSwapId, setActiveSwapId] = useState<string>("SWAP-4471");
  const [liveUnits, setLiveUnits] = useState<Unit[]>(units);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readWorkflowState();
      if (saved.crisisId) setActiveCrisisId(saved.crisisId);
      if (saved.sku) setSelectedSku(saved.sku);
      if (saved.partName) setSelectedPartName(saved.partName);
      if (saved.swapId) setActiveSwapId(saved.swapId);
      if (saved.lastPingId) setLastPingId(saved.lastPingId);
      if (saved.lenderUnitId) setSelectedLenderUnitId(saved.lenderUnitId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Hydrate MIDC unit directory from real backend when available.
  useEffect(() => {
    if (apiClient.isMock) return;
    let active = true;
    apiClient
      .getCrises()
      .then((res) => {
        if (active && res.units.length > 0) setLiveUnits(res.units);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      setEvents((current) => [event, ...current].slice(0, 6));
      if (isUptimeEvent(event) && event.type === "inventory.updated") {
        setConfirmation({
          unitId: event.payload.unitId,
          unitName:
            liveUnits.find((unit) => unit.id === event.payload.unitId)?.name ??
            event.payload.unitId,
          photoUrl: "",
          at: event.at,
        });
      }
    });
    return () => handle.unsubscribe();
  }, [liveUnits]);

  const activeCrisis = crises.find((crisis) => crisis.status === "ACTIVE") ?? crises[0];
  const radarUnits = useMemo(
    () =>
      liveUnits
        .filter((unit) => unit.location)
        .map((unit) => ({
          id: unit.id,
          name: unit.name,
          status: unit.status,
          location: unit.location!,
          distanceKm: unitDistanceKm(unit),
        })),
    [liveUnits],
  );
  const radarActive = events.some((event) => event.type === "unit.ping");

  return (
    <div className="space-y-6">
      <BurnCounter
        startAt={activeCrisis?.createdAt ?? new Date().toISOString()}
        hourlyCost={hourlyCost}
        onHourlyCostChange={setHourlyCost}
      />

      <section className="panel p-4 sm:p-6">
        <AiCrisisSearch
          hourlyDowntimeCostInr={hourlyCost}
          onSearchResult={(result) => {
            setActiveCrisisId(result.crisis.id);
            if (result.options[0]) {
              setSelectedSku(result.options[0].matchedSku);
              setSelectedPartName(result.options[0].partName);
              setSelectedTier(result.options[0].tier);
              setSelectedBounty(result.options[0].bountyInr);
              setSelectedMrp(result.options[0].partCostInr);
              setSelectedLenderUnitId(result.options[0].unit.id);
            }
          }}
          onSelectOption={(opt) => {
            setSelectedSku(opt.sku);
            setSelectedPartName(opt.partName);
            setSelectedTier(opt.tier);
            setSelectedBounty(opt.bountyInr);
            setSelectedMrp(opt.partCostInr);
            setSelectedLenderUnitId(opt.unitId);
          }}
        />
      </section>

      <section className="panel p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
          <h2 className="panel-title">Hingna / Butibori MIDC radar</h2>
          <span
            className={`status-pill ${radarActive ? "border-accent animate-pulse" : "border-edge"}`}
          >
            {radarActive ? "PING ACTIVE" : "IDLE"}
          </span>
        </div>
        <RadarMap
          factory={FACTORY_A}
          units={radarUnits}
          radarActive={radarActive}
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {radarUnits.slice(0, 9).map((unit) => (
            <div
              key={unit.id}
              className="soft-card flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-[11px]"
            >
              <span className="truncate text-ink-soft">{unit.name}</span>
              <span className="value shrink-0">{unit.distanceKm.toFixed(1)} km</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-4 sm:p-6">
        <SmartPingPanel
          crisisId={activeCrisisId}
          units={liveUnits}
          requestingUnitName={org?.name ?? "Nagpur Agro Industries"}
          defaultSku={selectedSku}
          defaultPartName={selectedPartName}
          defaultTier={selectedTier}
          defaultBountyInr={selectedBounty}
          onPingBroadcast={(pings) => {
            if (pings[0]) {
              setLastPingId(pings[0].id);
              setSelectedLenderUnitId(pings[0].targetUnitId);
            }
          }}
        />
      </section>

      <section className="panel p-4 sm:p-6">
        <h2 className="panel-title mb-4 border-b border-edge pb-3 sm:mb-5">Live ping response</h2>
        {events.length === 0 ? (
          <p className="empty-state text-xs">
            Waiting for storekeeper confirmations. Broadcast a ping above or trigger from /ingest in another tab.
          </p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-3 rounded-r-xl border-l-2 border-accent bg-forest-pale/70 px-3 py-2 text-[11px]"
              >
                <span className="min-w-0 truncate text-ink-soft">
                  {event.type} · {"unitId" in event.payload ? event.payload.unitId : "cluster"}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-muted">
                  {new Date(event.at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
        {confirmation ? (
          <div className="soft-card border-success mt-5 p-4">
            <p className="label text-success">Storekeeper confirmed</p>
            <p className="mt-2 text-sm font-semibold text-ink">{confirmation.unitName}</p>
            <p className="text-[11px] text-muted">
              Update received {new Date(confirmation.at).toLocaleTimeString()}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/rgp/RGP-DEMO-7F3A"
                className="secondary-button px-4 py-2.5 text-[10px]"
              >
                View gate pass
              </Link>
            </div>
          </div>
        ) : null}
      </section>

      <section className="panel p-4 sm:p-6">
        <h2 className="panel-title mb-4 border-b border-edge pb-3 sm:mb-5">Atomic swap</h2>
        <SwapConsole
          crisisId={activeCrisisId}
          pingId={lastPingId}
          lenderUnitId={selectedLenderUnitId}
          sku={selectedSku}
          partMrpInr={selectedMrp}
          tier={selectedTier}
          onSwapChange={(swap) => setActiveSwapId(swap.id)}
        />
      </section>

      <section className="panel p-4 sm:p-6">
        <EquivalenceWorkbench swapId={activeSwapId} />
      </section>

      <section className="panel p-4 sm:p-6">
        <h2 className="panel-title mb-4 border-b border-edge pb-3 sm:mb-5">Crisis unit roster</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {liveUnits.map((unit) => (
            <div
              key={unit.id}
              className="soft-card flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{unit.name}</p>
                <p className="text-[10px] text-muted">
                  {unit.status} ·{" "}
                  {typeof unit.trustScore === "number"
                    ? `Trust ${unit.trustScore}/100`
                    : activeCrisisFor(unit.id, crises)?.title ?? "no active crisis"}
                </p>
              </div>
              <Link
                href={`/storekeeper/${encodeURIComponent(unit.id)}`}
                className="ghost-button shrink-0 px-2 py-1 text-[10px]"
              >
                Open →
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
