import type {
  Crisis,
  ImmunityRecord,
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
    location: { lat: 40.7128, lng: -74.006 },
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
    location: { lat: 40.68, lng: -73.98 },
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
    storekeeperName: "Ada Okafor",
    supplies: [],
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
