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

      <section className="panel p-5">
        <AiCrisisSearch />
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label">Hingna / Butibori MIDC radar</h2>
          <span className={`status-pill ${radarActive ? "border-accent text-accent animate-pulse" : "border-edge text-white/40"}`}>
            {radarActive ? "PING ACTIVE" : "IDLE"}
          </span>
        </div>
        <RadarMap
          factory={FACTORY_A}
          units={radarUnits}
          radarActive={radarActive}
        />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {radarUnits.map((unit) => (
            <div key={unit.id} className="flex justify-between border border-edge px-3 py-2 text-[11px]">
              <span className="text-white/65">{unit.name}</span>
              <span className="text-accent">{unit.distanceKm.toFixed(1)} km</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-5">
        <SmartPingPanel
          crisisId={activeCrisis?.id ?? "crisis-flood-01"}
          units={units}
          requestingUnitName="Nagpur Agro Industries"
        />
      </section>

      <section className="panel p-5">
        <h2 className="label mb-4">Live ping response</h2>
        {events.length === 0 ? (
          <p className="text-xs text-white/35">
            Waiting for storekeeper confirmations. Trigger a ping from /ingest in another tab.
          </p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <div key={event.id} className="flex justify-between border-l-2 border-accent bg-black/30 px-3 py-2 text-[11px]">
                <span className="text-white/70">
                  {event.type} · {"unitId" in event.payload ? event.payload.unitId : "cluster"}
                </span>
                <span className="text-white/35">{new Date(event.at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        )}
        {confirmation ? (
          <div className="mt-4 border border-success bg-success/5 p-4">
            <p className="label text-success">Storekeeper confirmed</p>
            <p className="mt-1 text-sm text-white">{confirmation.unitName}</p>
            <p className="text-[11px] text-white/45">
              Shelf verification photo received {new Date(confirmation.at).toLocaleTimeString()}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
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
                className="border border-accent bg-accent px-3 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-black"
              >
                Trigger Atomic Swap
              </button>
              <Link
                href="/rgp/RGP-DEMO-7F3A"
                className="border border-edge px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-white/65 hover:border-accent"
              >
                View gate pass
              </Link>
            </div>
          </div>
        ) : null}
      </section>

      <section className="panel p-5">
        <h2 className="label mb-4">Atomic swap</h2>
        <SwapConsole />
      </section>

      <section className="panel p-5">
        <EquivalenceWorkbench swapId="SWAP-4471" />
      </section>

      <section className="panel p-5">
        <h2 className="label mb-4">Crisis unit roster</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {units.map((unit) => (
            <div key={unit.id} className="flex items-center justify-between border border-edge px-3 py-2">
              <div>
                <p className="text-sm text-white">{unit.name}</p>
                <p className="text-[10px] text-white/35">
                  {unit.status} · {activeCrisisFor(unit.id, crises)?.title ?? "no active crisis"}
                </p>
              </div>
              <Link
                href={`/storekeeper/${unit.id}`}
                className="text-[10px] uppercase tracking-[0.12em] text-accent"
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
