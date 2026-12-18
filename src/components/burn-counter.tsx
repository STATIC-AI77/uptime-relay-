"use client";

import { useEffect, useState } from "react";

export function BurnCounter({ startAt }: { startAt: string }) {
  const [hourlyCost, setHourlyCost] = useState(25000);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const tick = () => setElapsedMs(Date.now() - new Date(startAt).getTime());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startAt]);

  const burned = (hourlyCost * elapsedMs) / 3_600_000;
  const hours = Math.floor(elapsedMs / 3_600_000);
  const minutes = Math.floor((elapsedMs % 3_600_000) / 60_000);
  const seconds = Math.floor((elapsedMs % 60_000) / 1000);

  return (
    <div className="border border-danger bg-danger/5 p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-danger/70">Live downtime burn</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-danger sm:text-5xl">
            ₹{burned.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-white/45">
            {hours}h {minutes}m {seconds}s since incident start
          </p>
        </div>
        <label className="block">
          <span className="label block">Hourly downtime cost</span>
          <span className="mt-1 flex items-center border border-edge bg-black/40 px-3">
            <span className="text-danger">₹</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={hourlyCost}
              onChange={(event) => setHourlyCost(Number(event.target.value) || 0)}
              className="w-32 bg-transparent py-2 text-sm tabular-nums text-white outline-none"
            />
            <span className="text-xs text-white/40">/hr</span>
          </span>
        </label>
      </div>
    </div>
  );
}
