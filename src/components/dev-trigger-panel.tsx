"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import type { UptimeEvent } from "../../contract/events";

export function DevTriggerPanel() {
  const [events, setEvents] = useState<UptimeEvent[]>([]);
  const connected = apiClient.isMock;

  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      setEvents((current) => [event, ...current].slice(0, 8));
    });
    return () => handle.unsubscribe();
  }, []);

  function trigger(type: "ping" | "status") {
    void apiClient
      .ingestEvent({
        unitId: "unit-north-01",
        type: type === "ping" ? "PING" : "STATUS_REPORT",
        payload: type === "ping" ? { note: "Manual tab ping" } : { status: "ONLINE" },
      })
      .then(() => {
        setEvents((current) =>
          [
            {
              v: 1,
              id: `local-${Date.now()}`,
              type: type === "ping" ? "unit.ping" : "unit.status_changed",
              at: new Date().toISOString(),
              source: "mock",
              payload:
                type === "ping"
                  ? {
                      ping: {
                        id: `local-ping-${Date.now()}`,
                        unitId: "unit-north-01",
                        at: new Date().toISOString(),
                        source: "AGENT",
                        note: "This tab ping",
                      },
                      unit: {
                        id: "unit-north-01",
                        name: "North Clinic",
                        status: "ONLINE",
                        lastPingAt: new Date().toISOString(),
                      },
                    }
                  : {
                      unitId: "unit-north-01",
                      previous: "OFFLINE",
                      next: "ONLINE",
                      at: new Date().toISOString(),
                    },
            } as UptimeEvent,
            ...current,
          ].slice(0, 8),
        );
      });
  }

  return (
    <section className="panel p-5">
      <div className="mb-4 flex items-center justify-between border-b border-edge pb-3">
        <h2 className="label">Dev trigger / laptop to phone simulator</h2>
        <span className="status-pill border-accent text-accent">
          {connected ? "READY" : "WSS"}
        </span>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-white/50">
        Open this page in two tabs. Events emitted here broadcast over
        BroadcastChannel so the other tab receives them instantly.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => trigger("ping")}
          className="border border-accent bg-accent px-3 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-black hover:bg-white"
        >
          Send ping
        </button>
        <button
          type="button"
          onClick={() => trigger("status")}
          className="border border-edge px-3 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white hover:border-accent hover:text-accent"
        >
          Force online
        </button>
      </div>
      <div className="mt-5 space-y-1">
        {events.length === 0 ? (
          <p className="text-xs text-white/35">No events received yet.</p>
        ) : (
          events.map((event) => (
            <div
              key={event.id}
              className="flex justify-between gap-3 border-l-2 border-accent bg-black/30 px-3 py-2 text-[11px]"
            >
              <span className="text-white">{event.type}</span>
              <span className="text-white/40">{new Date(event.at).toLocaleTimeString()}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
