"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  type UptimeEvent,
  isUptimeEvent,
} from "../../contract/events";
import type {
  Crisis,
  InspectionStatus,
  PartCondition,
  Unit,
} from "../../contract/types";
import { apiClient } from "@/lib/api";
import {
  FACTORY_A,
  activeCrisisFor,
  estimateEtaMinutes,
  unitDistanceKm,
} from "@/lib/demo-data";
import { readWorkflowState } from "@/lib/workflow-state";
import { AiCrisisSearch } from "@/components/ai-crisis-search";
import { BurnCounter } from "@/components/burn-counter";
import { EquivalenceWorkbench } from "@/components/equivalence-workbench";
import { useOrg } from "@/components/org-provider";
import { UsedPartWarningBanner } from "@/components/quarantine-delivery-panel";
import { RadarMap } from "@/components/radar-map";
import { SmartPingPanel } from "@/components/smart-ping-panel";
import { SwapConsole } from "@/components/swap-console";

interface Confirmation {
  unitId: string;
  unitName: string;
  photoUrl: string;
  at: string;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  inspectionStatus?: InspectionStatus;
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
  const [pingedUnitIds, setPingedUnitIds] = useState<string[]>([]);
  const [confirmedUnitId, setConfirmedUnitId] = useState<string | undefined>(undefined);
  const [routeMetaByUnit, setRouteMetaByUnit] = useState<
    Record<string, { etaMinutes: number; tier: 1 | 2 | 3 }>
  >({});
  const [lastPingId, setLastPingId] = useState<string | undefined>(undefined);
  const [activeSwapId, setActiveSwapId] = useState<string>("SWAP-4471");
  const [confirmedPartCondition, setConfirmedPartCondition] = useState<PartCondition>("NEW_WITH_PAPERS");
  const [confirmedProvenanceNote, setConfirmedProvenanceNote] = useState<string | null>(null);
  const [confirmedInspectionStatus, setConfirmedInspectionStatus] = useState<InspectionStatus | undefined>(undefined);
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
      if (saved.partCondition) setConfirmedPartCondition(saved.partCondition);
      if (saved.provenanceNote !== undefined) setConfirmedProvenanceNote(saved.provenanceNote);
      if (saved.inspectionStatus) setConfirmedInspectionStatus(saved.inspectionStatus);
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
        setConfirmedUnitId(event.payload.unitId);
        setSelectedLenderUnitId(event.payload.unitId);
        if (event.payload.swapId) setActiveSwapId(event.payload.swapId);
        if (event.payload.partCondition) setConfirmedPartCondition(event.payload.partCondition);
        if (event.payload.provenanceNote !== undefined) {
          setConfirmedProvenanceNote(event.payload.provenanceNote);
        }
        if (event.payload.inspectionStatus) {
          setConfirmedInspectionStatus(event.payload.inspectionStatus);
        }
        setConfirmation({
          unitId: event.payload.unitId,
          unitName:
            liveUnits.find((unit) => unit.id === event.payload.unitId)?.name ??
            event.payload.unitId,
          photoUrl: "",
          at: event.at,
          partCondition: event.payload.partCondition,
          provenanceNote: event.payload.provenanceNote,
          inspectionStatus: event.payload.inspectionStatus,
        });
      } else if (isUptimeEvent(event) && event.type === "unit.ping") {
        const pingUnitId = event.payload.unit?.id ?? event.payload.ping?.unitId;
        if (pingUnitId) {
          setPingedUnitIds((current) =>
            current.includes(pingUnitId) ? current : [...current, pingUnitId],
          );
        }
      }
    });
    return () => handle.unsubscribe();
  }, [liveUnits]);

  const activeCrisis = crises.find((crisis) => crisis.status === "ACTIVE") ?? crises[0];
  const radarUnits = useMemo(
    () =>
      liveUnits
        .filter((unit) => unit.location)
        .map((unit) => {
          const distanceKm = unitDistanceKm(unit);
          const meta = routeMetaByUnit[unit.id];
          return {
            id: unit.id,
            name: unit.name,
            status: unit.status,
            location: unit.location!,
            distanceKm,
            etaMinutes: meta?.etaMinutes ?? estimateEtaMinutes(distanceKm),
            tier: meta?.tier,
          };
        }),
    [liveUnits, routeMetaByUnit],
  );
  const radarActive =
    pingedUnitIds.length > 0 || events.some((event) => event.type === "unit.ping");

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
          selectedUnitId={selectedLenderUnitId}
          onSearchResult={(result) => {
            setActiveCrisisId(result.crisis.id);
            const nextMeta: Record<string, { etaMinutes: number; tier: 1 | 2 | 3 }> = {};
            for (const opt of result.options) {
              nextMeta[opt.unit.id] = {
                etaMinutes: opt.etaMinutes,
                tier: opt.tier,
              };
            }
            setRouteMetaByUnit(nextMeta);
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
            setRouteMetaByUnit((current) => ({
              ...current,
              [opt.unitId]: { etaMinutes: opt.etaMinutes, tier: opt.tier },
            }));
          }}
        />
      </section>

      <section className="panel p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
          <h2 className="panel-title">Hingna / Butibori MIDC radar</h2>
          <div className="flex flex-wrap items-center gap-2">
            {confirmedUnitId ? (
              <span className="status-pill border-success">LENDER CONFIRMED</span>
            ) : null}
            <span
              className={`status-pill ${radarActive ? "border-accent animate-pulse" : "border-edge"}`}
            >
              {radarActive ? "PING ACTIVE" : "IDLE"}
            </span>
          </div>
        </div>
        <RadarMap
          factory={FACTORY_A}
          units={radarUnits}
          radarActive={radarActive}
          selectedUnitId={selectedLenderUnitId}
          pingedUnitIds={pingedUnitIds}
          confirmedUnitId={confirmedUnitId}
          onSelectUnit={(unitId) => {
            setSelectedLenderUnitId(unitId);
          }}
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {radarUnits.slice(0, 9).map((unit) => {
            const isSelected = unit.id === selectedLenderUnitId;
            const isConfirmed = unit.id === confirmedUnitId;
            const isPinged = pingedUnitIds.includes(unit.id);
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => setSelectedLenderUnitId(unit.id)}
                className={`soft-card flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-left text-[11px] transition ${
                  isConfirmed
                    ? "border-success bg-success-soft/70 ring-1 ring-success/40"
                    : isSelected
                      ? "border-accent bg-forest-pale/60 ring-1 ring-accent/35"
                      : isPinged
                        ? "border-warning bg-warning-soft/50"
                        : "soft-card-hover"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isConfirmed
                        ? "bg-emerald-600"
                        : isSelected
                          ? "bg-blue-600"
                          : isPinged
                            ? "bg-amber-500"
                            : unit.status === "ONLINE"
                              ? "bg-success"
                              : unit.status === "OFFLINE"
                                ? "bg-danger"
                                : "bg-purple"
                    }`}
                  />
                  <span className="truncate font-medium text-ink-soft">{unit.name}</span>
                </span>
                <span className="value shrink-0 text-[11px]">
                  {unit.etaMinutes}m · {unit.distanceKm.toFixed(1)} km
                </span>
              </button>
            );
          })}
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
            if (pings.length > 0) {
              setPingedUnitIds(pings.map((ping) => ping.targetUnitId));
            }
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
            {confirmation.partCondition === "USED_NO_PAPERS" ? (
              <div className="mt-3">
                <UsedPartWarningBanner
                  provenanceNote={confirmation.provenanceNote}
                  compact
                />
              </div>
            ) : null}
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
          partCondition={confirmedPartCondition}
          provenanceNote={confirmedProvenanceNote}
          inspectionStatus={confirmedInspectionStatus}
          onSwapChange={(swap) => {
            setActiveSwapId(swap.id);
            if (swap.partCondition) setConfirmedPartCondition(swap.partCondition);
            if (swap.provenanceNote !== undefined) {
              setConfirmedProvenanceNote(swap.provenanceNote);
            }
            if (swap.inspectionStatus) setConfirmedInspectionStatus(swap.inspectionStatus);
            if (
              swap.lenderUnitId &&
              ["CONFIRMED", "ESCROW_LOCKED", "RGP_ISSUED", "RESTOCK_ORDERED", "COMPLETED"].includes(
                swap.status,
              )
            ) {
              setConfirmedUnitId(swap.lenderUnitId);
              setSelectedLenderUnitId(swap.lenderUnitId);
            }
          }}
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
