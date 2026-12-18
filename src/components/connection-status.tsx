"use client";

import { useEffect, useState } from "react";
import { apiClient, type ConnectionStatus } from "@/lib/api";

export function ConnectionStatusDot() {
  const [status, setStatus] = useState<ConnectionStatus>(() =>
    apiClient.isMock ? "mock" : "connecting",
  );

  useEffect(() => {
    const handle = apiClient.subscribe(() => {});
    const timer = window.setInterval(() => setStatus(handle.getStatus()), 1000);
    return () => {
      window.clearInterval(timer);
      handle.unsubscribe();
    };
  }, []);

  const color =
    status === "connected" || status === "mock"
      ? "bg-success"
      : status === "offline"
        ? "bg-danger"
        : "bg-warning animate-pulse";

  return (
    <span
      className="inline-flex items-center gap-2 border border-edge px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-white/55"
      title={`Realtime status: ${status}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${color}`} />
      {status}
    </span>
  );
}
