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
import { AiCrisisSearch } from "@/components/ai-crisis-search";
import { BurnCounter } from "@/components/burn-counter";
import { EquivalenceWorkbench } from "@/components/equivalence-workbench";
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
  const [events, setEvents] = useState<UptimeEvent[]>([]);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      setEvents((current) => [event, ...current].slice(0, 6));
      if (
        isUptimeEvent(event) &&
        event.type === "inventory.updated" &&
        event.payload.unitId === "unit-north-01"
      ) {
        setConfirmation({
          unitId: event.payload.unitId,
          unitName: units.find((unit) => unit.id === event.payload.unitId)?.name ?? "Matched unit",
          photoUrl: "",
          at: event.at,
        });
      }
    });
    return () => handle.unsubscribe();
  }, [units]);

  const activeCrisis = crises.find((crisis) => crisis.status === "ACTIVE") ?? crises[0];
  const radarUnits = useMemo(
    () =>
      units
        .filter((unit) => unit.location)
        .map((unit) => ({
          id: unit.id,
          name: unit.name,
          status: unit.status,
          location: unit.location!,
          distanceKm: unitDistanceKm(unit),
        })),
    [units],
  );
  const radarActive = events.some((event) => event.type === "unit.ping");

  return (
    <div className="space-y-6">
      <BurnCounter startAt={activeCrisis?.createdAt ?? new Date().toISOString()} />

      <section className="panel p-6">
        <AiCrisisSearch />
      </section>

      <section className="panel p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="panel-title">Hingna / Butibori MIDC radar</h2>
          <span className={`status-pill ${radarActive ? "border-accent animate-pulse" : "border-edge"}`}>
            {radarActive ? "PING ACTIVE" : "IDLE"}
          </span>
        </div>
        <RadarMap
          factory={FACTORY_A}
          units={radarUnits}
          radarActive={radarActive}
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {radarUnits.map((unit) => (
            <div key={unit.id} className="soft-card flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-[11px]">
              <span className="truncate text-ink-soft">{unit.name}</span>
              <span className="value shrink-0">{unit.distanceKm.toFixed(1)} km</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-6">
        <SmartPingPanel
          crisisId={activeCrisis?.id ?? "crisis-flood-01"}
          units={units}
          requestingUnitName="Nagpur Agro Industries"
        />
      </section>

      <section className="panel p-6">
        <h2 className="panel-title mb-5 border-b border-edge pb-3">Live ping response</h2>
        {events.length === 0 ? (
          <p className="empty-state text-xs">
            Waiting for storekeeper confirmations. Trigger a ping from /ingest in another tab.
          </p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <div key={event.id} className="flex items-center justify-between gap-3 rounded-r-xl border-l-2 border-accent bg-forest-pale/70 px-3 py-2 text-[11px]">
                <span className="text-ink-soft">
                  {event.type} · {"unitId" in event.payload ? event.payload.unitId : "cluster"}
                </span>
                <span className="font-mono text-[10px] text-muted">{new Date(event.at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        )}
        {confirmation ? (
          <div className="soft-card border-success mt-5 p-4">
            <p className="label text-success">Storekeeper confirmed</p>
            <p className="mt-2 text-sm font-semibold text-ink">{confirmation.unitName}</p>
            <p className="text-[11px] text-muted">
              Shelf verification photo received {new Date(confirmation.at).toLocaleTimeString()}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  apiClient.publish({
                    v: 1,
                    id: `swap-${Date.now()}`,
                    type: "inventory.updated",
                    at: new Date().toISOString(),
                    source: "mock",
                    payload: {
                      unitId: confirmation.unitId,
                      items: [],
                      updatedAt: new Date().toISOString(),
                    },
                  })
                }
                className="primary-button px-4 py-2.5 text-[10px]"
              >
                Trigger Atomic Swap
              </button>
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

      <section className="panel p-6">
        <h2 className="panel-title mb-5 border-b border-edge pb-3">Atomic swap</h2>
        <SwapConsole />
      </section>

      <section className="panel p-6">
        <EquivalenceWorkbench swapId="SWAP-4471" />
      </section>

      <section className="panel p-6">
        <h2 className="panel-title mb-5 border-b border-edge pb-3">Crisis unit roster</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {units.map((unit) => (
            <div key={unit.id} className="soft-card flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">{unit.name}</p>
                <p className="text-[10px] text-muted">
                  {unit.status} · {activeCrisisFor(unit.id, crises)?.title ?? "no active crisis"}
                </p>
              </div>
              <Link
                href={`/storekeeper/${unit.id}`}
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
