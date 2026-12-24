"use client";

import { useRef, useState } from "react";
import type {
  CrisisSearchResponse,
  MarketplaceCategory,
} from "../../contract/types";
import { useOrg } from "@/components/org-provider";
import { VoiceSearch } from "@/components/voice-search";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { rescueResultsFor } from "@/lib/demo-data";

const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिंदी" },
  { code: "mr-IN", label: "मराठी" },
];

const CATEGORIES: MarketplaceCategory[] = [
  "BEARING",
  "V_BELT",
  "PROXIMITY_SENSOR",
  "SOLENOID_VALVE",
  "VFD_DRIVE",
  "HYDRAULIC_VALVE",
  "OTHER",
];

interface DisplayCard {
  key: string;
  tier: 1 | 2 | 3;
  tierLabel: string;
  sku: string;
  name: string;
  unitId: string;
  unitName: string;
  etaMinutes: number;
  confidence: number;
  partCostInr: number;
  bountyInr: number;
  specTags: string[];
  savedVsOem: number;
  reason: string;
  isDemo: boolean;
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

export function AiCrisisSearch({
  hourlyDowntimeCostInr = 25000,
  selectedUnitId,
  onSearchResult,
  onSelectOption,
}: {
  hourlyDowntimeCostInr?: number;
  selectedUnitId?: string;
  onSearchResult?: (response: CrisisSearchResponse) => void;
  onSelectOption?: (option: {
    sku: string;
    partName: string;
    tier: 1 | 2 | 3;
    bountyInr: number;
    partCostInr: number;
    unitId: string;
    etaMinutes: number;
  }) => void;
}) {
  const { notify } = useToast();
  const { unitId } = useOrg();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("");
  const [oemLeadTimeHours, setOemLeadTimeHours] = useState("72");
  const [imageBase64, setImageBase64] = useState("");
  const [imageName, setImageName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<CrisisSearchResponse | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const cleanQuery = query.replace(/^(en-IN|hi-IN|mr-IN)\s*/, "").trim();

  const localCards: DisplayCard[] =
    response || !apiClient.isMock
      ? []
      : rescueResultsFor(cleanQuery).map((result) => ({
          key: result.sku,
          tier: result.tier,
          tierLabel: result.tierLabel,
          sku: result.sku,
          name: result.name,
          unitId: result.unitId,
          unitName: result.unitName,
          etaMinutes: result.etaMinutes,
          confidence: result.confidence,
          partCostInr: 1450,
          bountyInr: result.bounty,
          specTags: result.specTags,
          savedVsOem: result.savedVsOem,
          reason: "Mock preview · run search for API result",
          isDemo: true,
        }));

  const cards: DisplayCard[] = response
    ? response.options.map((option, index) => ({
        key: `${option.tier}-${option.matchedSku}-${index}`,
        tier: option.tier,
        tierLabel: tierLabel(option.tier),
        sku: option.matchedSku,
        name: `${option.brand} ${option.partName}`.trim(),
        unitId: option.unit.id,
        unitName: option.unit.name,
        etaMinutes: option.etaMinutes,
        confidence: Math.round(option.confidenceScore * 100),
        partCostInr: option.partCostInr,
        bountyInr: option.bountyInr,
        specTags: [
          `₹${option.partCostInr.toLocaleString("en-IN")} part`,
          `₹${option.bountyInr.toLocaleString("en-IN")} bounty`,
          `${option.distanceKm.toFixed(1)} km`,
          ...Object.entries(response.aiExtraction?.specs ?? {})
            .slice(0, 2)
            .map(([key, value]) => `${key}: ${value}`),
        ],
        savedVsOem: option.savingsInr,
        reason:
          option.equivalenceNote ??
          `Trust ${option.unit.trustScore}/100 · ${option.unit.zone.replace(/_/g, " ")}`,
        isDemo: false,
      }))
    : localCards;

  async function search() {
    if (!cleanQuery && !imageBase64) {
      notify("Type a part or attach a photo first.", "error");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const leadTime = Number(oemLeadTimeHours);
      const result = await apiClient.searchCrisis({
        requestingUnitId: unitId,
        querySku: cleanQuery || undefined,
        partDescription: cleanQuery || undefined,
        category: category || undefined,
        imageBase64: imageBase64 || undefined,
        hourlyDowntimeCostInr: Math.max(0, Number(hourlyDowntimeCostInr) || 25000),
        oemLeadTimeHours: Number.isFinite(leadTime) && leadTime > 0 ? leadTime : undefined,
      });
      setResponse(result);
      onSearchResult?.(result);
      if (result.aiExtraction?.extractedSku) {
        setQuery(result.aiExtraction.extractedSku);
        notify(`AI identified ${result.aiExtraction.extractedSku}`);
      } else {
        notify(`Found ${result.options.length} rescue option${result.options.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Crisis search failed.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="label">Breakdown search</span>
        <span className="chip">
          {response ? `Live · ${cards.length}` : `${cards.length}`} rescue paths
        </span>
      </div>
      <div className="mt-4">
        <VoiceSearch query={query} onQuery={setQuery} languages={LANGUAGES} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Category (optional)</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="control mt-1.5 w-full px-3 py-2 text-xs"
          >
            <option value="">Auto-detect</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">OEM lead time (hours)</span>
          <input
            type="number"
            min={1}
            step={1}
            value={oemLeadTimeHours}
            onChange={(event) => setOemLeadTimeHours(event.target.value)}
            className="control mt-1.5 w-full px-3 py-2 text-xs"
          />
        </label>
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
            } catch (err) {
              notify(err instanceof Error ? err.message : "Image upload failed.", "error");
            }
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="secondary-button w-full px-4 py-2.5 text-[10px] sm:w-auto"
        >
          Upload / Snap Part Photo
        </button>
        <button
          type="button"
          onClick={() => void search()}
          disabled={loading || (!cleanQuery && !imageBase64)}
          className="primary-button w-full px-4 py-2.5 text-[10px] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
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

      {error ? (
        <p className="soft-card border-danger mt-5 p-3 text-xs text-danger">{error}</p>
      ) : null}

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
            <span className="chip purple-badge">{response.aiExtraction.category}</span>
            {Object.entries(response.aiExtraction.specs).map(([key, value]) => (
              <span key={key} className="chip purple-badge">
                {key}: {value}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {response && imageBase64 && !response.aiExtraction ? (
        <p className="soft-card border-warning mt-5 p-3 text-xs text-warning">
          Photo confidence was too low. Showing fallback rescue options returned by the backend.
        </p>
      ) : null}

      {response ? (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="metric-card flex flex-col items-start justify-between gap-1 text-[11px] sm:flex-row sm:items-center sm:gap-2">
            <span className="label shrink-0">Crisis ID</span>{" "}
            <span className="value max-w-full truncate text-[11px]" title={response.crisis.id}>
              {response.crisis.id}
            </span>
          </div>
          <div className="metric-card flex items-center justify-between gap-2 text-[11px]">
            <span className="label">Exact</span>{" "}
            <span className="value">{response.summary.exactMatches}</span>
          </div>
          <div className="metric-card flex items-center justify-between gap-2 text-[11px]">
            <span className="label">Equivalent</span>{" "}
            <span className="value">{response.summary.equivalentMatches}</span>
          </div>
          <div className="metric-card flex flex-col items-start justify-between gap-1 text-[11px] sm:flex-row sm:items-center sm:gap-2">
            <span className="label shrink-0">Best savings</span>{" "}
            <span className="font-mono text-[11px] font-semibold text-success">
              ₹{response.summary.bestSavingsInr.toLocaleString("en-IN")}
            </span>
          </div>
        </div>
      ) : null}

      <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {cards.length === 0 ? (
          <p className="empty-state text-xs md:col-span-3">
            Query a part SKU/name such as &ldquo;6205 bearing&rdquo;, &ldquo;V-belt&rdquo;, or &ldquo;sensor&rdquo;, or attach a nameplate photo, then click &ldquo;Identify &amp; Search&rdquo;.
          </p>
        ) : (
          cards.map((card) => {
            const isSelected = Boolean(selectedUnitId && card.unitId === selectedUnitId);
            return (
            <article
              key={card.key}
              onClick={() => {
                if (!onSelectOption) return;
                onSelectOption({
                  sku: card.sku,
                  partName: card.name,
                  tier: card.tier,
                  bountyInr: card.bountyInr,
                  partCostInr: card.partCostInr,
                  unitId: card.unitId,
                  etaMinutes: card.etaMinutes,
                });
              }}
              className={`soft-card soft-card-hover flex flex-col p-4 ${
                onSelectOption ? "cursor-pointer" : ""
              } ${
                isSelected
                  ? "border-accent bg-forest-pale/35 ring-2 ring-accent/30"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`${tierBadgeClass(card.tierLabel)} max-w-full whitespace-normal leading-tight`}>
                  {card.tierLabel}
                </span>
                <span className="font-mono text-[10px] font-semibold text-muted">
                  {isSelected ? "ON MAP · " : ""}{card.confidence}%
                </span>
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
                  <p className="mt-1 font-mono text-[11px] font-semibold text-success">
                    {card.confidence}%
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-success/30 bg-success-soft px-3 py-2">
                  <p className="label text-success">₹ Saved vs. OEM wait</p>
                  <p className="mt-1 text-lg font-bold text-success">
                    ₹{card.savedVsOem.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
              {onSelectOption ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectOption({
                      sku: card.sku,
                      partName: card.name,
                      tier: card.tier,
                      bountyInr: card.bountyInr,
                      partCostInr: card.partCostInr,
                      unitId: card.unitId,
                      etaMinutes: card.etaMinutes,
                    });
                    notify(`Selected ${card.sku} for ping routing`);
                  }}
                  className={`${isSelected ? "primary-button" : "secondary-button"} mt-3 w-full py-2 text-[10px]`}
                >
                  {isSelected ? "Selected on radar map" : "Use for smart ping"}
                </button>
              ) : null}
            </article>
            );
          })
        )}
      </div>
    </div>
  );
}
