"use client";

import { useRef, useState } from "react";
import type { CrisisSearchResponse } from "../../contract/types";
import { VoiceSearch } from "@/components/voice-search";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { rescueResultsFor } from "@/lib/demo-data";

const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिंदी" },
  { code: "mr-IN", label: "मराठी" },
];

interface DisplayCard {
  key: string;
  tierLabel: string;
  name: string;
  unitName: string;
  etaMinutes: number;
  confidence: number;
  specTags: string[];
  savedVsOem: number;
  reason: string;
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

function tierBadgeClass(label: string): string {
  if (label.startsWith("Tier 1")) return "chip chip-active";
  if (label.startsWith("Tier 2")) return "chip purple-badge";
  return "chip border-warning/40 bg-warning-soft text-warning";
}

function tierLabel(tier: number): string {
  if (tier === 1) return "Tier 1 · Exact Match";
  if (tier === 2) return "Tier 2 · Cross-Brand Equivalent";
  return "Tier 3 · Local CNC/Rewind Fallback";
}

export function AiCrisisSearch() {
  const { notify } = useToast();
  const [query, setQuery] = useState("");
  const [imageBase64, setImageBase64] = useState("");
  const [imageName, setImageName] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<CrisisSearchResponse | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const cleanQuery = query.replace(/^(en-IN|hi-IN|mr-IN)\s*/, "");
  const localCards: DisplayCard[] = response
    ? []
    : rescueResultsFor(cleanQuery).map((result) => ({
        key: result.sku,
        tierLabel: result.tierLabel,
        name: result.name,
        unitName: result.unitName,
        etaMinutes: result.etaMinutes,
        confidence: result.confidence,
        specTags: result.specTags,
        savedVsOem: result.savedVsOem,
        reason: "Mock rescue index · exact catalog match",
      }));
  const cards: DisplayCard[] = response
    ? response.options.map((option, index) => ({
        key: `${option.tier}-${option.matchedSku}-${index}`,
        tierLabel: tierLabel(option.tier),
        name: `${option.brand} ${option.partName}`,
        unitName: option.unit.name,
        etaMinutes: option.etaMinutes,
        confidence: Math.round(option.confidenceScore * 100),
        specTags: [
          `₹${option.partCostInr.toLocaleString("en-IN")} part`,
          ...Object.entries(response.aiExtraction?.specs ?? {})
            .slice(0, 3)
            .map(([key, value]) => `${key}: ${value}`),
        ],
        savedVsOem: option.savingsInr,
        reason:
          option.equivalenceNote ??
          `Trust ${option.unit.trustScore}/100 · ${option.unit.zone.replace("_", " ")}`,
      }))
    : localCards;

  async function search() {
    if (!cleanQuery.trim() && !imageBase64) {
      notify("Type a part or attach a photo first.", "error");
      return;
    }
    setLoading(true);
    try {
      const result = await apiClient.searchCrisis({
        requestingUnitId: "unit-north-01",
        querySku: cleanQuery || undefined,
        imageBase64: imageBase64 || undefined,
      });
      setResponse(result);
      if (result.aiExtraction) setQuery(result.aiExtraction.extractedSku);
      if (result.aiExtraction) {
        notify(`AI identified ${result.aiExtraction.extractedSku}`);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Crisis search failed.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="label">Breakdown search</span>
        <span className="chip">{cards.length} rescue paths found</span>
      </div>
      <div className="mt-4">
        <VoiceSearch query={query} onQuery={setQuery} languages={LANGUAGES} />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <input
          key={inputKey}
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              const base64 = await readImage(file);
              setImageBase64(base64);
              setImageName(file.name);
              setResponse(null);
            } catch (error) {
              notify(error instanceof Error ? error.message : "Image upload failed.", "error");
            }
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="secondary-button px-4 py-2.5 text-[10px]"
        >
          Upload / Snap Part Photo
        </button>
        <button
          type="button"
          onClick={() => void search()}
          disabled={loading || (!cleanQuery.trim() && !imageBase64)}
          className="primary-button px-4 py-2.5 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? "Searching…" : "Identify & Search"}
        </button>
        {imageName ? (
          <button
            type="button"
            onClick={() => {
              setImageBase64("");
              setImageName("");
              setInputKey((value) => value + 1);
            }}
            className="inline-flex max-w-56 items-center gap-1 truncate text-[10px] font-semibold text-forest-deep hover:text-purple-rich hover:underline"
          >
            {imageName} ✕
          </button>
        ) : null}
      </div>
      {loading ? (
        <p className="soft-card border-purple mt-5 animate-pulse p-3 text-xs text-purple-rich">
          {imageBase64
            ? "Identifying part from photo & searching MIDC..."
            : "Searching MIDC rescue paths..."}
        </p>
      ) : null}
      {response?.aiExtraction ? (
        <div className="soft-card border-purple mt-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="label text-purple">AI identified part</p>
            <span className="status-pill border-success">
              {Math.round(response.aiExtraction.confidence * 100)}% confidence
            </span>
          </div>
          <p className="mt-3 font-mono text-sm font-bold text-purple-rich">
            {response.aiExtraction.extractedSku}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {response.aiExtraction.brand} · {response.aiExtraction.partName}
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <span className="chip purple-badge">
              {response.aiExtraction.category}
            </span>
            {Object.entries(response.aiExtraction.specs).map(([key, value]) => (
              <span key={key} className="chip purple-badge">
                {key}: {value}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {response && !response.aiExtraction ? (
        <p className="soft-card border-warning mt-5 p-3 text-xs text-warning">
          Photo confidence was too low. Showing fallback fabrication paths from live rescue options.
        </p>
      ) : null}
      {response ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="metric-card flex items-center justify-between gap-2 text-[11px]">
            <span className="label">Exact</span> <span className="value">{response.summary.exactMatches}</span>
          </div>
          <div className="metric-card flex items-center justify-between gap-2 text-[11px]">
            <span className="label">Equivalent</span> <span className="value">{response.summary.equivalentMatches}</span>
          </div>
          <div className="metric-card flex items-center justify-between gap-2 text-[11px]">
            <span className="label">Best savings</span>{" "}
            <span className="font-mono text-[11px] font-semibold text-success">₹{response.summary.bestSavingsInr.toLocaleString("en-IN")}</span>
          </div>
        </div>
      ) : null}
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {cards.length === 0 ? (
          <p className="empty-state text-xs md:col-span-3">
            Query a part such as “6205 bearing”, “VFD”, or “PLC”, or attach a nameplate photo.
          </p>
        ) : (
          cards.map((card) => (
            <article
              key={card.key}
              className="soft-card soft-card-hover flex flex-col p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`${tierBadgeClass(card.tierLabel)} max-w-full whitespace-normal leading-tight`}>
                  {card.tierLabel}
                </span>
                <span className="font-mono text-[10px] font-semibold text-muted">{card.confidence}%</span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-ink">{card.name}</h3>
              <p className="mt-1 text-[11px] text-ink-soft">{card.unitName}</p>
              <p className="mt-1 text-[10px] text-muted">{card.reason}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {card.specTags.map((tag) => (
                  <span key={tag} className="chip">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-edge pt-3 text-[11px]">
                <div>
                  <p className="label">ETA</p>
                  <p className="value mt-1">{card.etaMinutes} min</p>
                </div>
                <div>
                  <p className="label">Match</p>
                  <p className="mt-1 font-mono text-[11px] font-semibold text-success">{card.confidence}%</p>
                </div>
                <div className="col-span-2 rounded-xl border border-success/30 bg-success-soft px-3 py-2">
                  <p className="label text-success">₹ Saved vs. OEM wait</p>
                  <p className="mt-1 text-lg font-bold text-success">
                    ₹{card.savedVsOem.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
