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
    <div className="grid gap-6 lg:grid-cols-2">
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
          className="upload-zone min-h-60 cursor-pointer px-6 py-8"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-forest-soft/30 bg-paper-bright text-2xl text-forest-main shadow-sm">
            ⇪
          </span>
          <p className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">Drop register photo, messy CSV, or GST invoice</p>
          <p className="mt-2 text-[11px] tracking-[0.04em] text-muted">
            PNG / JPG / CSV / PDF · probabilistic extraction in mock mode
          </p>
          {fileName ? (
            <p className="mt-4 inline-flex rounded-full border border-success/30 bg-success-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-success">
              {fileName}
            </p>
          ) : null}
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
        <p className="label mt-6">Quick-load demo artifacts</p>
        <div className="mt-3 space-y-2.5">
          {GHOST_ARTIFACTS.map((artifact) => (
            <button
              key={artifact.id}
              type="button"
              onClick={() => {
                setFileName(artifact.name);
                void load(artifact.id);
              }}
              className={`soft-card soft-card-hover flex w-full items-center justify-between gap-4 px-4 py-3 text-left ${
                selected === artifact.id ? "border-accent bg-forest-pale" : ""
              }`}
            >
              <span className="text-xs font-medium text-ink">{artifact.name}</span>
              <span className="text-[10px] uppercase tracking-[0.08em] text-muted">{artifact.detail}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="soft-card p-5">
        <div className="flex items-center justify-between gap-3 border-b border-edge pb-4">
          <h3 className="panel-title">Before / after extraction</h3>
          <span className={`status-pill ${extracting ? "border-warning text-warning" : "border-success text-success"}`}>
            {extracting ? "EXTRACTING" : "READY"}
          </span>
        </div>
        {vectorizedCount > 0 ? (
          <p className="mt-4 rounded-xl border border-success/30 bg-success-soft px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-success">
            Indexed {vectorizedCount} parts for AI semantic search
          </p>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-edge bg-paper/70 p-4">
            <p className="label">Before</p>
            <div className="mt-3 space-y-2.5">
              {EXTRACTED_STOCK.map((item) => (
                <div key={item.sku} className="rounded-xl border border-edge/80 bg-paper-bright/60 p-3 text-[10px] text-muted">
                  <span className="font-medium text-ink-soft">{item.name}</span>
                  <span className="text-muted"> — unparsed row</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-forest-soft/35 bg-forest-pale/60 p-4">
            <p className="label text-forest">After · probabilistic</p>
            <div className="mt-3 space-y-2.5">
              {EXTRACTED_STOCK.map((item) => (
                <div key={item.sku} className="rounded-xl border border-edge bg-paper-bright p-3 shadow-sm">
                  <p className="text-[11px] font-medium text-ink">{item.name}</p>
                  <div className="mt-1.5 flex justify-between text-[10px] font-semibold">
                    <span className="text-forest-main">×{item.quantity}</span>
                    <span className="text-success">{Math.round(item.confidence * 100)}%</span>
                  </div>
                  <p className="mt-1.5 text-[9px] uppercase tracking-[0.06em] text-muted">{item.source}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
