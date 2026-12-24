"use client";

import { useEffect, useState } from "react";
import { useOrg } from "@/components/org-provider";
import { apiClient } from "@/lib/api";
import type { UptimeEvent } from "../../contract/events";

export function DevTriggerPanel() {
  const { unitId, org } = useOrg();
  const activeUnitId = unitId || "unit-north-01";
  const activeUnitName = org?.name ?? activeUnitId;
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
        unitId: activeUnitId,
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
              source: apiClient.isMock ? "mock" : "server",
              payload:
                type === "ping"
                  ? {
                      ping: {
                        id: `local-ping-${Date.now()}`,
                        unitId: activeUnitId,
                        at: new Date().toISOString(),
                        source: "AGENT",
                        note: "This tab ping",
                      },
                      unit: {
                        id: activeUnitId,
                        name: activeUnitName,
                        status: "ONLINE",
                        lastPingAt: new Date().toISOString(),
                      },
                    }
                  : {
                      unitId: activeUnitId,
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
    <section className="panel p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3">
        <h2 className="panel-title">Dev trigger / laptop to phone simulator</h2>
        <span className="status-pill border-accent">
          {connected ? "READY" : "WSS"}
        </span>
      </div>
      <p className="mb-5 text-xs leading-relaxed text-ink-soft">
        Open this page in two tabs. Events emitted here broadcast over
        BroadcastChannel so the other tab receives them instantly.
      </p>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
        <button
          type="button"
          onClick={() => trigger("ping")}
          className="primary-button w-full px-4 py-2.5 text-[10px] sm:w-auto"
        >
          Send ping
        </button>
        <button
          type="button"
          onClick={() => trigger("status")}
          className="secondary-button w-full px-4 py-2.5 text-[10px] sm:w-auto"
        >
          Force online
        </button>
      </div>
      <div className="mt-6 space-y-2">
        {events.length === 0 ? (
          <p className="empty-state text-xs">No events received yet.</p>
        ) : (
          events.map((event) => (
            <div
              key={event.id}
              className="flex items-center justify-between gap-3 rounded-r-xl border-l-2 border-accent bg-forest-pale/70 px-3 py-2 text-[11px]"
            >
              <span className="min-w-0 truncate font-medium text-ink">{event.type}</span>
              <span className="shrink-0 font-mono text-[10px] text-muted">{new Date(event.at).toLocaleTimeString()}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
