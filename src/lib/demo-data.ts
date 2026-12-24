import type { Crisis, Unit } from "../../contract/types";

export interface RescueResult {
  sku: string;
  name: string;
  tier: 1 | 2 | 3;
  tierLabel: string;
  unitId: string;
  unitName: string;
  etaMinutes: number;
  confidence: number;
  specTags: string[];
  savedVsOem: number;
  bounty: number;
}

export interface DemoCatalogItem {
  sku: string;
  name: string;
  aliases: string[];
  specTags: string[];
  oemWaitHours: number;
  mrp: number;
}

export const FACTORY_A = {
  id: "factory-a",
  name: "Factory A — Hingna MIDC",
  location: { lat: 21.1145, lng: 79.0742 },
  gstin: "27AABCU9603R1ZM",
};

export const DEMO_CATALOG: DemoCatalogItem[] = [
  {
    sku: "BRG-6205ZZ",
    name: "Deep groove ball bearing 6205-ZZ",
    aliases: ["bearing", "बेयरिंग", "बेअरिंग"],
    specTags: ["25mm bore", "52mm OD", "ZZ shield"],
    oemWaitHours: 72,
    mrp: 1450,
  },
  {
    sku: "VFD-3P-5HP",
    name: "3-phase VFD 5HP",
    aliases: ["vfd", "drive", "ड्राइव", "वीएफडी"],
    specTags: ["415V", "3 phase", "5HP"],
    oemWaitHours: 48,
    mrp: 18500,
  },
  {
    sku: "PLC-DI-16",
    name: "PLC digital input module 16ch",
    aliases: ["plc", "module", "पीएलसी"],
    specTags: ["24V DC", "16 DI", "DIN rail"],
    oemWaitHours: 96,
    mrp: 22400,
  },
  {
    sku: "SEAL-25-40-7",
    name: "Rotary shaft seal 25x40x7",
    aliases: ["seal", "सील"],
    specTags: ["NBR", "25x40x7"],
    oemWaitHours: 36,
    mrp: 420,
  },
];

export const RESCUE_RESULTS: RescueResult[] = [
  {
    sku: "BRG-6205ZZ",
    name: "Deep groove ball bearing 6205-ZZ",
    tier: 1,
    tierLabel: "Tier 1 · Exact Match",
    unitId: "unit-north-01",
    unitName: "North Clinic Stores",
    etaMinutes: 18,
    confidence: 96,
    specTags: ["25mm bore", "52mm OD", "ZZ shield"],
    savedVsOem: 68000,
    bounty: 218,
  },
  {
    sku: "BRG-6205ZZ-EQ",
    name: "SKF 6205-2Z cross-brand equivalent",
    tier: 2,
    tierLabel: "Tier 2 · Cross-Brand Equivalent",
    unitId: "unit-south-02",
    unitName: "Butibori Depot",
    etaMinutes: 34,
    confidence: 84,
    specTags: ["25mm bore", "52mm OD", "2Z shield"],
    savedVsOem: 52000,
    bounty: 218,
  },
  {
    sku: "BRG-6205-CNC",
    name: "Local CNC rewind + shield rebuild",
    tier: 3,
    tierLabel: "Tier 3 · Local CNC/Rewind Fallback",
    unitId: "unit-east-03",
    unitName: "Hingna Rewind Works",
    etaMinutes: 52,
    confidence: 61,
    specTags: ["Rebuilt", "Shield retained", "72hr warranty"],
    savedVsOem: 31000,
    bounty: 218,
  },
];

export const SWAP_STEPS = [
  "OPEN",
  "PINGING",
  "CONFIRMED",
  "ESCROW_LOCKED",
  "RGP_ISSUED",
  "RESTOCK_ORDERED",
] as const;

export type SwapStep = (typeof SWAP_STEPS)[number];

export interface GhostArtifact {
  id: string;
  name: string;
  kind: "image" | "csv" | "invoice";
  detail: string;
}

export const GHOST_ARTIFACTS: GhostArtifact[] = [
  {
    id: "register-photo",
    name: "register-page.jpg",
    kind: "image",
    detail: "Handwritten stock register",
  },
  {
    id: "messy-csv",
    name: "store-export.csv",
    kind: "csv",
    detail: "Semi-structured ERP export",
  },
  {
    id: "gst-invoice",
    name: "gst-invoice.pdf",
    kind: "invoice",
    detail: "Vendor GST purchase invoice",
  },
];

export interface ExtractedStock {
  sku: string;
  name: string;
  quantity: number;
  confidence: number;
  source: string;
}

export const EXTRACTED_STOCK: ExtractedStock[] = [
  {
    sku: "BRG-6205ZZ",
    name: "6205-ZZ bearing",
    quantity: 4,
    confidence: 0.94,
    source: "register-page.jpg · line 7",
  },
  {
    sku: "VFD-3P-5HP",
    name: "5HP VFD",
    quantity: 1,
    confidence: 0.87,
    source: "store-export.csv · row 12",
  },
  {
    sku: "SEAL-25-40-7",
    name: "25x40x7 oil seal",
    quantity: 9,
    confidence: 0.72,
    source: "gst-invoice.pdf · item 3",
  },
];

export interface RepeatBreakdown {
  sku: string;
  name: string;
  incidents: number;
  factories: number;
  trend: string;
}

export const REPEAT_BREAKDOWNS: RepeatBreakdown[] = [
  { sku: "BRG-6205ZZ", name: "6205-ZZ bearing", incidents: 14, factories: 6, trend: "+22%" },
  { sku: "VFD-3P-5HP", name: "5HP VFD", incidents: 9, factories: 4, trend: "+11%" },
  { sku: "SEAL-25-40-7", name: "25x40x7 oil seal", incidents: 7, factories: 5, trend: "+8%" },
];

export interface SafetyPool {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  contributors: Array<{ factory: string; sharePercent: number; cost: number }>;
  totalValue: number;
}

export const SAFETY_POOLS: SafetyPool[] = [
  {
    id: "pool-bearing",
    name: "Shared bearing safety stock",
    sku: "BRG-6205ZZ",
    quantity: 12,
    totalValue: 17400,
    contributors: [
      { factory: "Factory A", sharePercent: 40, cost: 6960 },
      { factory: "Factory B", sharePercent: 35, cost: 6090 },
      { factory: "Factory C", sharePercent: 25, cost: 4350 },
    ],
  },
  {
    id: "pool-vfd",
    name: "Shared drive safety stock",
    sku: "VFD-3P-5HP",
    quantity: 3,
    totalValue: 55500,
    contributors: [
      { factory: "Factory A", sharePercent: 50, cost: 27750 },
      { factory: "Factory D", sharePercent: 50, cost: 27750 },
    ],
  },
];

export interface TrustScore {
  factory: string;
  score: number;
  fulfilled: number;
  avgResponseMinutes: number;
}

export const TRUST_SCORES: TrustScore[] = [
  { factory: "Factory A", score: 94, fulfilled: 38, avgResponseMinutes: 12 },
  { factory: "Factory B", score: 88, fulfilled: 31, avgResponseMinutes: 17 },
  { factory: "Factory C", score: 76, fulfilled: 24, avgResponseMinutes: 26 },
  { factory: "Factory D", score: 69, fulfilled: 19, avgResponseMinutes: 34 },
];

export function matchCatalog(query: string): DemoCatalogItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  return DEMO_CATALOG.filter((item) =>
    [item.sku, item.name, ...item.aliases].some((candidate) =>
      candidate.toLowerCase().includes(normalized),
    ),
  );
}

export function rescueResultsFor(query: string): RescueResult[] {
  const matched = matchCatalog(query);
  if (matched.length === 0) return [];
  return RESCUE_RESULTS.filter((result) =>
    matched.some((item) => result.sku.includes(item.sku.split("-")[0] ?? "")),
  );
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function unitDistanceKm(unit: Unit): number {
  return unit.location ? haversineKm(FACTORY_A.location, unit.location) : 0;
}

export function estimateEtaMinutes(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 0;
  return Math.max(8, Math.round(distanceKm * 4 + 6));
}

export function activeCrisisFor(unitId: string, crises: Crisis[]): Crisis | undefined {
  return crises.find(
    (crisis) => crisis.status === "ACTIVE" && crisis.affectedUnitIds.includes(unitId),
  );
}
