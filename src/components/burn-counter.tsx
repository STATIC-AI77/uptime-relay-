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
    <div className="soft-card border-danger p-5">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="label text-danger">Live downtime burn</p>
          <p className="mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums text-danger sm:text-5xl">
            ₹{burned.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-3 text-[11px] uppercase tracking-[0.14em] text-muted">
            {hours}h {minutes}m {seconds}s since incident start
          </p>
        </div>
        <label className="block">
          <span className="label block">Hourly downtime cost</span>
          <span className="mt-2 flex items-center rounded-[13px] border border-edge bg-paper-bright px-3 shadow-sm transition focus-within:border-forest-soft focus-within:shadow-[0_0_0_3px_rgba(120,150,129,0.2)]">
            <span className="text-danger">₹</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={hourlyCost}
              onChange={(event) => setHourlyCost(Number(event.target.value) || 0)}
              className="w-28 rounded-none border-0 bg-transparent px-1 py-2 text-sm tabular-nums text-ink outline-none focus:shadow-none focus-visible:outline-none"
            />
            <span className="text-xs text-muted">/hr</span>
          </span>
        </label>
      </div>
    </div>
  );
}
