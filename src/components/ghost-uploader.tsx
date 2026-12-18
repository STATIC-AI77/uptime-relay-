"use client";

import { useRef, useState } from "react";
import { EXTRACTED_STOCK, GHOST_ARTIFACTS } from "@/lib/demo-data";

export function GhostUploader() {
  const [selected, setSelected] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [extracting, setExtracting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function load(id: string) {
    setSelected(id);
    setExtracting(true);
    window.setTimeout(() => setExtracting(false), 650);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            setFileName(event.dataTransfer.files[0]?.name ?? "dropped-artifact");
            load("register-photo");
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter") inputRef.current?.click();
          }}
          className="flex min-h-56 cursor-pointer flex-col items-center justify-center border-2 border-dashed border-edge bg-black/20 text-center transition hover:border-accent"
        >
          <span className="text-3xl text-accent">⇪</span>
          <p className="mt-3 text-sm text-white">Drop register photo, messy CSV, or GST invoice</p>
          <p className="mt-1 text-[11px] text-white/35">
            PNG / JPG / CSV / PDF · probabilistic extraction in mock mode
          </p>
          {fileName ? <p className="mt-3 text-[11px] text-success">{fileName}</p> : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.csv,.pdf"
          className="hidden"
          onChange={(event) => {
            const name = event.target.files?.[0]?.name;
            if (name) {
              setFileName(name);
              load("register-photo");
            }
          }}
        />
        <p className="label mt-5">Quick-load demo artifacts</p>
        <div className="mt-2 space-y-2">
          {GHOST_ARTIFACTS.map((artifact) => (
            <button
              key={artifact.id}
              type="button"
              onClick={() => {
                setFileName(artifact.name);
                load(artifact.id);
              }}
              className={`flex w-full items-center justify-between border px-3 py-2 text-left ${
                selected === artifact.id ? "border-accent bg-accent/10" : "border-edge hover:border-white/40"
              }`}
            >
              <span className="text-xs text-white">{artifact.name}</span>
              <span className="text-[10px] text-white/35">{artifact.detail}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between border-b border-edge pb-3">
          <h3 className="label">Before / after extraction</h3>
          <span className={`status-pill ${extracting ? "border-warning text-warning" : "border-success text-success"}`}>
            {extracting ? "EXTRACTING" : "READY"}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="border border-edge bg-black/20 p-3">
            <p className="label">Before</p>
            <div className="mt-3 space-y-2 opacity-45">
              {EXTRACTED_STOCK.map((item) => (
                <div key={item.sku} className="border border-edge p-2 text-[10px] text-white/60">
                  {item.name} — unparsed row
                </div>
              ))}
            </div>
          </div>
          <div className="border border-accent/50 bg-accent/5 p-3">
            <p className="label text-accent/70">After · probabilistic</p>
            <div className="mt-3 space-y-2">
              {EXTRACTED_STOCK.map((item) => (
                <div key={item.sku} className="border border-edge bg-black/30 p-2">
                  <p className="text-[11px] text-white">{item.name}</p>
                  <div className="mt-1 flex justify-between text-[10px]">
                    <span className="text-accent">×{item.quantity}</span>
                    <span className="text-success">{Math.round(item.confidence * 100)}%</span>
                  </div>
                  <p className="mt-1 text-[9px] text-white/30">{item.source}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
