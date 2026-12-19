"use client";

import { useRef, useState } from "react";
import type { InventorySourceType, MarketplaceItem } from "../../contract/types";
import { useOrg } from "@/components/org-provider";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { GHOST_ARTIFACTS } from "@/lib/demo-data";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read file"));
    reader.readAsDataURL(file);
  });
}

function sourceTypeFor(id: string, file?: File): InventorySourceType {
  if (file?.name.toLowerCase().endsWith(".csv")) return "TALLY_CSV";
  if (file?.name.toLowerCase().endsWith(".pdf")) return "GST_INVOICE_PDF";
  if (id === "messy-csv") return "TALLY_CSV";
  if (id === "gst-invoice") return "GST_INVOICE_PDF";
  if (id === "manual-seed") return "MANUAL_SEED";
  return "HANDWRITTEN_REGISTER";
}

function formatQty(item: MarketplaceItem): string {
  if (typeof item.quantity === "number") return `×${item.quantity}`;
  if (
    typeof item.estimatedQtyMin === "number" &&
    typeof item.estimatedQtyMax === "number"
  ) {
    return item.estimatedQtyMin === item.estimatedQtyMax
      ? `~${item.estimatedQtyMin}`
      : `~${item.estimatedQtyMin}–${item.estimatedQtyMax}`;
  }
  return "×1";
}

export function GhostUploader() {
  const { notify } = useToast();
  const { unitId } = useOrg();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [rawText, setRawText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vectorizedCount, setVectorizedCount] = useState(0);
  const [extractedItems, setExtractedItems] = useState<MarketplaceItem[]>([]);

  async function load(id: string, file?: File) {
    setSelected(id);
    setExtracting(true);
    setError(null);
    setVectorizedCount(0);
    try {
      const artifact = GHOST_ARTIFACTS.find((item) => item.id === id);
      const sourceType = sourceTypeFor(id, file);
      const contentBase64 = file ? await readAsDataUrl(file) : undefined;
      const result = await apiClient.ingestInventory({
        unitId,
        sourceType,
        fileName: file?.name ?? artifact?.name,
        contentBase64,
        rawText: rawText.trim() || undefined,
      });
      setVectorizedCount(result.vectorizedCount);
      setExtractedItems(result.items);
      notify(
        `Extracted ${result.extractedCount} item${result.extractedCount === 1 ? "" : "s"} (${sourceType})`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Inventory ingest failed.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setExtracting(false);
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
            if (!file) return;
            setFileName(file.name);
            void load("register-photo", file);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
          }}
          className="upload-zone min-h-44 cursor-pointer px-4 py-6 sm:min-h-56 sm:px-6 sm:py-8"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-forest-soft/30 bg-paper-bright text-2xl text-forest-main shadow-sm">
            ⇪
          </span>
          <p className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">
            Drop register photo, Tally CSV, or GST invoice PDF
          </p>
          <p className="mt-2 break-words text-[11px] tracking-[0.04em] text-muted">
            PNG / JPG / CSV / PDF · POST /api/inventory/ingest · Unit: {unitId}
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

        <div className="mt-4">
          <label className="block">
            <span className="label">Optional manual text / CSV snippet</span>
            <textarea
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              rows={2}
              placeholder="e.g. 4 nos SKF 6205-2RS bearing, 2 pcs Fenner B52 belt"
              className="control mt-2 w-full px-3 py-2 text-xs"
            />
          </label>
          <button
            type="button"
            disabled={extracting}
            onClick={() => {
              setFileName("manual-seed");
              void load("manual-seed");
            }}
            className="secondary-button mt-2 px-3.5 py-2 text-[10px]"
          >
            {extracting ? "Ingesting…" : "Run MANUAL_SEED ingestion"}
          </button>
        </div>

        <p className="label mt-6">Quick-load demo artifacts</p>
        <div className="mt-3 space-y-2.5">
          {GHOST_ARTIFACTS.map((artifact) => (
            <button
              key={artifact.id}
              type="button"
              disabled={extracting}
              onClick={() => {
                setFileName(artifact.name);
                void load(artifact.id);
              }}
              className={`soft-card soft-card-hover flex w-full flex-col items-start gap-1 px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                selected === artifact.id ? "border-accent bg-forest-pale" : ""
              }`}
            >
              <span className="text-xs font-medium text-ink">{artifact.name}</span>
              <span className="text-[10px] uppercase tracking-[0.08em] text-muted">
                {artifact.detail}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="soft-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-4">
          <h3 className="panel-title">Before / after extraction</h3>
          <span
            className={`status-pill ${
              extracting
                ? "border-warning text-warning"
                : error
                  ? "border-danger text-danger"
                  : extractedItems.length > 0
                    ? "border-success text-success"
                    : "border-edge"
            }`}
          >
            {extracting
              ? "EXTRACTING"
              : error
                ? "ERROR"
                : extractedItems.length > 0
                  ? `${extractedItems.length} PARSED`
                  : "READY"}
          </span>
        </div>

        {error ? (
          <p className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5 text-xs text-danger">
            {error}
          </p>
        ) : null}

        {vectorizedCount > 0 ? (
          <p className="mt-4 rounded-xl border border-success/30 bg-success-soft px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-success">
            Indexed {vectorizedCount} parts for AI semantic search
          </p>
        ) : null}

        {extractedItems.length === 0 ? (
          <div className="empty-state mt-4 text-xs">
            Upload a file, paste a snippet, or select an artifact to see live extraction output from{" "}
            <code className="font-mono text-[11px]">POST /api/inventory/ingest</code>.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-edge bg-paper/70 p-4">
              <p className="label">Raw / Before</p>
              <div className="mt-3 space-y-2.5">
                {extractedItems.map((item) => (
                  <div
                    key={`raw-${item.id}`}
                    className="rounded-xl border border-edge/80 bg-paper-bright/60 p-3 text-[10px] text-muted"
                  >
                    <span className="break-words font-medium text-ink-soft">
                      {item.rawSnippet ?? item.partName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-forest-soft/35 bg-forest-pale/60 p-4">
              <p className="label text-forest">After · normalized</p>
              <div className="mt-3 space-y-2.5">
                {extractedItems.map((item) => (
                  <div
                    key={`parsed-${item.id}`}
                    className="rounded-xl border border-edge bg-paper-bright p-3 shadow-sm"
                  >
                    <p className="text-[11px] font-medium text-ink">{item.partName}</p>
                    <div className="mt-1.5 flex justify-between text-[10px] font-semibold">
                      <span className="text-forest-main">{formatQty(item)}</span>
                      {typeof item.confidenceScore === "number" ? (
                        <span className="text-success">
                          {Math.round(item.confidenceScore * 100)}%
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 break-all text-[9px] uppercase tracking-[0.06em] text-muted">
                      {item.normalizedSku ?? item.sku}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
