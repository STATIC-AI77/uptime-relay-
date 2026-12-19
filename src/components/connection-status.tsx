"use client";

import { useEffect, useState } from "react";
import { apiClient, type ConnectionStatus } from "@/lib/api";

export function ConnectionStatusDot() {
  const [status, setStatus] = useState<ConnectionStatus>(() =>
    apiClient.isMock ? "mock" : "connecting",
  );
  const [tooltip, setTooltip] = useState<string>(
    apiClient.isMock
      ? "Mode: Mock fixtures + BroadcastChannel"
      : `Checking ${apiClient.apiOrigin}/health`,
  );

  useEffect(() => {
    let active = true;

    const checkHealth = () => {
      if (apiClient.isMock) {
        setStatus("mock");
        setTooltip("Mode: Mock fixtures + BroadcastChannel");
        return;
      }
      apiClient
        .getHealth()
        .then((health) => {
          if (!active) return;
          setStatus("connected");
          const uptimeMin = Math.floor((health.uptime ?? 0) / 60);
          setTooltip(
            `Backend online (${health.message}) · uptime ${uptimeMin}m · ${apiClient.apiOrigin}`,
          );
        })
        .catch((error: unknown) => {
          if (!active) return;
          setStatus("offline");
          setTooltip(
            `Backend unreachable (${error instanceof Error ? error.message : "offline"})`,
          );
        });
    };

    checkHealth();
    const timer = window.setInterval(checkHealth, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const color =
    status === "connected" || status === "mock"
      ? "bg-success"
      : status === "offline"
        ? "bg-danger"
        : "bg-warning animate-pulse";

  const label =
    status === "connected"
      ? "live"
      : status === "mock"
        ? "mock"
        : status === "offline"
          ? "offline"
          : "checking";

  return (
    <span className="chip gap-1.5 px-2 py-1 text-[9px] sm:gap-2 sm:px-2.5 sm:text-[10px]" title={tooltip}>
      <span className={`h-1.5 w-1.5 rounded-full ${color}`} />
      {label}
    </span>
  );
}
