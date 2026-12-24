import type {
  ClusterPool,
  ClusterPoolRecommendation,
  Crisis,
  EquivalentSuggestion,
  ImmunityRecord,
  MarketplaceItem,
  Ping,
  RgpToken,
  Unit,
} from "../../contract/types";

const now = 1_735_689_600_000;
const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

export const mockUnits: Unit[] = [
  {
    id: "unit-north-01",
    name: "North Clinic",
    status: "ONLINE",
    lastPingAt: iso(-12_000),
    location: { lat: 21.112, lng: 79.049 },
    storekeeperName: "Dana Reed",
    supplies: [
      {
        sku: "IV-SALINE-500",
        name: "Saline IV 500ml",
        quantity: 24,
        unit: "bag",
        updatedAt: iso(-3_600_000),
      },
      {
        sku: "GAUZE-STD",
        name: "Gauze rolls",
        quantity: 80,
        unit: "roll",
        updatedAt: iso(-7_200_000),
      },
    ],
  },
  {
    id: "unit-south-02",
    name: "South Depot",
    status: "DEGRADED",
    lastPingAt: iso(-95_000),
    location: { lat: 21.1185, lng: 79.026 },
    storekeeperName: "Miguel Santos",
    supplies: [
      {
        sku: "WATER-5L",
        name: "Water 5L",
        quantity: 12,
        unit: "can",
        updatedAt: iso(-86_400_000),
      },
    ],
  },
  {
    id: "unit-east-03",
    name: "East Field Station",
    status: "OFFLINE",
    lastPingAt: iso(-1_800_000),
    location: { lat: 21.1065, lng: 79.0085 },
    storekeeperName: "Ada Okafor",
    supplies: [],
  },
  {
    id: "unit-wadi-04",
    name: "Wadi Industrial Strip",
    status: "ONLINE",
    lastPingAt: iso(-45_000),
    location: { lat: 21.138, lng: 79.018 },
    storekeeperName: "Rohan Deshmukh",
    supplies: [
      {
        sku: "BRG-6205ZZ",
        name: "Deep groove ball bearing 6205-ZZ",
        quantity: 10,
        unit: "pcs",
        updatedAt: iso(-1_800_000),
      },
    ],
  },
  {
    id: "unit-mihan-05",
    name: "MIHAN Cargo / SEZ Gate",
    status: "ONLINE",
    lastPingAt: iso(-30_000),
    location: { lat: 21.062, lng: 79.051 },
    storekeeperName: "Sneha Kulkarni",
    supplies: [
      {
        sku: "SEAL-25-40-7",
        name: "Rotary shaft seal 25x40x7",
        quantity: 14,
        unit: "pcs",
        updatedAt: iso(-2_400_000),
      },
    ],
  },
  {
    id: "unit-sitabuldi-06",
    name: "Sitabuldi Hardware Hub",
    status: "ONLINE",
    lastPingAt: iso(-18_000),
    location: { lat: 21.1415, lng: 79.0825 },
    storekeeperName: "Amit Joshi",
    supplies: [
      {
        sku: "SKF-6205-2RS",
        name: "Deep Groove Ball Bearing 6205-2RS",
        quantity: 6,
        unit: "pcs",
        updatedAt: iso(-900_000),
      },
    ],
  },
];

export const mockCrises: Crisis[] = [
  {
    id: "crisis-flood-01",
    title: "Eastside flooding",
    severity: "HIGH",
    status: "ACTIVE",
    affectedUnitIds: ["unit-south-02", "unit-east-03"],
    createdAt: iso(-86_400_000),
    updatedAt: iso(-300_000),
    summary: "Rising water affecting depot access and field comms.",
  },
  {
    id: "crisis-grid-02",
    title: "Grid instability",
    severity: "MEDIUM",
    status: "CONTAINED",
    affectedUnitIds: ["unit-north-01"],
    createdAt: iso(-172_800_000),
    updatedAt: iso(-10_800_000),
    summary: "Backup generator online; monitoring fuel levels.",
  },
];

export const mockPings: Record<string, Ping[]> = Object.fromEntries(
  mockUnits.map((unit, unitIndex) => [
    unit.id,
    Array.from({ length: 5 }, (_, index) => ({
      id: `ping-${unit.id}-${index}`,
      unitId: unit.id,
      at: iso(-(index + 1) * 60_000),
      latencyMs: 40 + unitIndex * 90 + index * 7,
      source: "AGENT" as const,
      note: index === 0 ? "check-in ok" : undefined,
    })),
  ]),
);

export const mockRgpTokens: RgpToken[] = [
  {
    token: "RGP-DEMO-7F3A",
    unitId: "unit-north-01",
    crisisId: "crisis-grid-02",
    recipientName: "Dana Reed",
    authorizedItems: [
      {
        sku: "IV-SALINE-500",
        name: "Saline IV 500ml",
        quantity: 6,
        unit: "bag",
      },
    ],
    issuedAt: iso(-3_600_000),
    expiresAt: iso(86_400_000),
    redeemedAt: null,
    status: "ACTIVE",
  },
];

export const mockImmunityRecords: ImmunityRecord[] = mockUnits.map((unit, index) => ({
  unitId: unit.id,
  unitName: unit.name,
  immunityScore: [92, 61, 18][index] ?? 0,
  tier: (["GOLD", "BRONZE", "NONE"][index] ?? "NONE") as ImmunityRecord["tier"],
  lastEvaluatedAt: iso(-600_000),
  reasons: [
    unit.lastPingAt ? "Recent agent ping recorded" : "No recent agent ping",
    unit.supplies && unit.supplies.length > 0
      ? "Inventory snapshot present"
      : "Inventory snapshot stale or missing",
  ],
}));

export const mockMarketplaceItems: MarketplaceItem[] = [
  {
    id: "mkt-bearing-01",
    unitId: "unit_vidarbha_bearings",
    sellerName: "Vidarbha Bearings & Drives",
    sku: "SKF-6205-2RS",
    partName: "Deep Groove Ball Bearing 6205-2RS",
    brand: "SKF",
    category: "BEARING",
    quantity: 4,
    unitPriceInr: 650,
    imageUrls: [],
    rawSnippet: '["bearing-front.jpg","bearing-nameplate.jpg"]',
    validFrom: iso(-86_400_000),
    validUntil: iso(1_296_000_000),
    details: "Sealed stock, invoice verified",
    createdAt: iso(-7_200_000),
  },
  {
    id: "mkt-vfd-02",
    unitId: "unit_maharashtra_forge",
    sellerName: "Maharashtra Forge",
    sku: "VFD-3P-5HP",
    partName: "3-phase VFD 5HP",
    brand: "Delta",
    category: "VFD",
    quantity: 2,
    unitPriceInr: 18_500,
    imageUrls: [],
    rawSnippet: '["vfd-cabinet.jpg"]',
    validFrom: iso(-172_800_000),
    validUntil: iso(2_592_000_000),
    details: "Removed from line refresh, tested",
    createdAt: iso(-21_600_000),
  },
  {
    id: "mkt-seal-03",
    unitId: "unit_hingna_cnc",
    sellerName: "Hingna Rewind Works",
    sku: "SEAL-25-40-7",
    partName: "Rotary shaft seal 25x40x7",
    brand: "NOK",
    category: "SEAL",
    quantity: 9,
    unitPriceInr: 420,
    imageUrls: [],
    rawSnippet: '["seal-box.jpg"]',
    details: "NBR, shelf stock",
    createdAt: iso(-43_200_000),
  },
  {
    id: "mkt-plc-04",
    unitId: "unit_butibori_depot",
    sellerName: "Butibori Depot",
    sku: "PLC-DI-16",
    partName: "PLC digital input module 16ch",
    brand: "Siemens",
    category: "PLC",
    quantity: 1,
    unitPriceInr: 22_400,
    imageUrls: [],
    rawSnippet: '["plc-module.jpg"]',
    details: "Sealed anti-static packing",
    createdAt: iso(-64_800_000),
  },
];

export const mockClusterPools: ClusterPool[] = [
  {
    id: "pool-bearing",
    zone: "HINGNA_MIDC",
    sku: "BRG-6205ZZ",
    partName: "6205-ZZ bearing",
    category: "BEARING",
    affectedUnitsCount: 6,
    breakdownsLast90Days: 14,
    unitCostInr: 1450,
    perUnitContributionInr: 242,
    anchorDealerUnitId: "unit_vidarbha_bearings",
    anchorDealerName: "Vidarbha Bearings & Drives",
    estimatedDispatchMinutes: 18,
    isActive: true,
  },
  {
    id: "pool-vfd",
    zone: "HINGNA_MIDC",
    sku: "VFD-3P-5HP",
    partName: "3-phase VFD 5HP",
    category: "VFD",
    affectedUnitsCount: 4,
    breakdownsLast90Days: 9,
    unitCostInr: 18_500,
    perUnitContributionInr: 4625,
    anchorDealerUnitId: "unit_maharashtra_forge",
    anchorDealerName: "Maharashtra Forge",
    estimatedDispatchMinutes: 26,
    isActive: true,
  },
];

export const mockPoolRecommendations: ClusterPoolRecommendation[] = [
  {
    zone: "HINGNA_MIDC",
    sku: "SEAL-25-40-7",
    partName: "Rotary shaft seal 25x40x7",
    category: "SEAL",
    recommendedQty: 3,
    affectedUnitsCount: 5,
    predictedBreakdownsNext90Days: 7,
    estimatedUnitCostInr: 420,
    perUnitContributionInr: 252,
    anchorDealerUnitId: "unit_hingna_cnc",
    anchorDealerName: "Hingna Rewind Works",
    rationale:
      "Five Hingna factories logged seven seal failures this quarter; shared stock removes a 36-hour OEM wait.",
  },
  {
    zone: "HINGNA_MIDC",
    sku: "SKF-6205-2RS",
    partName: "Deep Groove Ball Bearing 6205-2RS",
    category: "BEARING",
    recommendedQty: 3,
    affectedUnitsCount: 4,
    predictedBreakdownsNext90Days: 4,
    estimatedUnitCostInr: 650,
    perUnitContributionInr: 488,
    anchorDealerUnitId: "unit_vidarbha_bearings",
    anchorDealerName: "Vidarbha Bearings & Drives",
    rationale:
      "Co-owning three bearings across four factories cuts emergency downtime wait during conveyor peak load.",
  },
];

export const mockEquivalentSuggestions: EquivalentSuggestion[] = [
  {
    id: "seq_sug_demo_pending",
    swapId: "SWAP-4471",
    primarySku: "UNMARKED-GERMAN-SHAFT-ROLLER-XYZ99",
    equivalentSku: "SKF-6205-2RS",
    primaryBrand: "UNMARKED",
    equivalentBrand: "SKF",
    category: "BEARING",
    specs: { boreMm: 25, type: "Deep Groove Ball Bearing" },
    compatibilityScore: 0.9,
    notes: "Verified drop-in replacement from completed swap SWAP-4471.",
    status: "PENDING",
    createdAt: iso(-1_800_000),
  },
];
