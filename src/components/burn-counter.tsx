"use client";

import { useEffect, useState } from "react";

export function BurnCounter({
  startAt,
  hourlyCost: controlledCost,
  onHourlyCostChange,
}: {
  startAt: string;
  hourlyCost?: number;
  onHourlyCostChange?: (value: number) => void;
}) {
  const [internalCost, setInternalCost] = useState(25000);
  const hourlyCost = controlledCost ?? internalCost;
  const setHourlyCost = (value: number) => {
    setInternalCost(value);
    onHourlyCostChange?.(value);
  };
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const tick = () => setElapsedMs(Math.max(0, Date.now() - new Date(startAt).getTime()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startAt]);

  const burned = (hourlyCost * elapsedMs) / 3_600_000;
  const hours = Math.floor(elapsedMs / 3_600_000);
  const minutes = Math.floor((elapsedMs % 3_600_000) / 60_000);
  const seconds = Math.floor((elapsedMs % 60_000) / 1000);

  return (
    <div className="soft-card border-danger p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4 sm:gap-5">
        <div className="min-w-0">
          <p className="label text-danger">Live downtime burn</p>
          <p className="mt-2 break-all font-mono text-[clamp(1.75rem,9vw,2.5rem)] font-bold tracking-tight tabular-nums text-danger sm:break-normal sm:text-5xl">
            ₹{burned.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-2.5 text-[10px] uppercase tracking-[0.12em] text-muted sm:mt-3 sm:text-[11px] sm:tracking-[0.14em]">
            {hours}h {minutes}m {seconds}s since incident start
          </p>
        </div>
        <label className="block w-full sm:w-auto">
          <span className="label block">Hourly downtime cost</span>
          <span className="mt-2 flex items-center rounded-[13px] border border-edge bg-paper-bright px-3 shadow-sm transition focus-within:border-forest-soft focus-within:shadow-[0_0_0_3px_rgba(120,150,129,0.2)]">
            <span className="text-danger">₹</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={hourlyCost}
              onChange={(event) => setHourlyCost(Number(event.target.value) || 0)}
              className="min-w-0 flex-1 rounded-none border-0 bg-transparent px-1 py-2 text-sm tabular-nums text-ink outline-none focus:shadow-none focus-visible:outline-none sm:w-28 sm:flex-none"
            />
            <span className="shrink-0 text-xs text-muted">/hr</span>
          </span>
        </label>
      </div>
    </div>
  );
}
