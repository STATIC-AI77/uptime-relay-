"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { EXTRACTED_STOCK, FACTORY_A, GHOST_ARTIFACTS } from "@/lib/demo-data";

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

function sourceTypeFor(id: string): string {
  if (id === "messy-csv") return "TALLY_CSV";
  if (id === "gst-invoice") return "GST_INVOICE";
  return "REGISTER_PHOTO";
}

export function GhostUploader() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [vectorizedCount, setVectorizedCount] = useState(0);

  async function load(id: string, file?: File) {
    setSelected(id);
    setExtracting(true);
    setVectorizedCount(0);
    try {
      const artifact = GHOST_ARTIFACTS.find((item) => item.id === id);
      const contentBase64 =
        file && file.type.startsWith("image/") ? await readImage(file) : undefined;
      const result = await apiClient.ingestInventory({
        unitId: FACTORY_A.id,
        sourceType: sourceTypeFor(id),
        fileName: file?.name ?? artifact?.name,
        contentBase64,
      });
      setVectorizedCount(result.vectorizedCount);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Inventory ingest failed.", "error");
    } finally {
      window.setTimeout(() => setExtracting(false), 650);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            setFileName(file?.name ?? "dropped-artifact");
            void load("register-photo", file);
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
            const file = event.target.files?.[0];
            if (!file) return;
            setFileName(file.name);
            void load("register-photo", file);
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
                void load(artifact.id);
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
        {vectorizedCount > 0 ? (
          <p className="mt-3 border border-success bg-success/5 px-3 py-2 text-[10px] uppercase tracking-[0.12em] text-success">
            Indexed {vectorizedCount} parts for AI semantic search
          </p>
        ) : null}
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
