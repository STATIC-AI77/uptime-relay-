import {
  isUptimeEvent,
  type EventHandler,
  type UptimeEvent,
} from "../../contract/events";
import type {
  ApproveEquivalentResponse,
  BillingDetailResponse,
  BillingListResponse,
  BillingSummary,
  BillingTransaction,
  BroadcastPingRequest,
  BroadcastPingResponse,
  BurnInStatus,
  ClusterImmunityResponse,
  ClusterRecommendationsResponse,
  ClusterZone,
  ConfirmDeliveryRequest,
  ConfirmDeliveryResponse,
  CreateClusterPoolInput,
  CreateInventoryInput,
  CreateInventoryResponse,
  CreatePaymentOrderResponse,
  UpdateInventoryInput,
  CreateSwapRequest,
  CrisisListResponse,
  CrisisSearchRequest,
  CrisisSearchResponse,
  CrisisSearchUnit,
  EquivalentSuggestionsResponse,
  EscrowBreakdown,
  EscrowPaymentStatus,
  GenerateRgpResponse,
  HealthResponse,
  ImmunityRecord,
  ImmunityResponse,
  IngestEventInput,
  IngestResponse,
  InspectArrivalRequest,
  InspectArrivalResponse,
  InspectionResult,
  InventoryIngestRequest,
  InventoryIngestResponse,
  InventoryListResponse,
  MarketplaceItem,
  MarketplaceSwap,
  OrgEnsureRequest,
  OrgEnsureResponse,
  OrgResponse,
  OrgUpdateRequest,
  OrderPartRequest,
  OrderPartResponse,
  PingCandidatesResponse,
  PingRespondRequest,
  PingRespondResponse,
  RejectUnsafeRequest,
  RejectUnsafeResponse,
  ResolveBurnInRequest,
  ResolveBurnInResponse,
  RgpResponse,
  RgpVerifyResponse,
  StorekeeperResponse,
  SuggestEquivalentResponse,
  SwapResponse,
  TransitionSwapRequest,
  TrustScore,
  Unit,
  UploadShelfPhotoRequest,
  UploadShelfPhotoResponse,
  VerifyPaymentRequest,
  VerifyPaymentResponse,
  VerifyRgpReturnRequest,
  VerifyRgpReturnResponse,
} from "../../contract/types";
import { computeEscrowBreakdown } from "./escrow";
import {
  EXTRACTED_STOCK,
  FACTORY_A,
  RESCUE_RESULTS,
  TRUST_SCORES,
  estimateEtaMinutes,
  haversineKm,
  matchCatalog,
} from "./demo-data";
import {
  mockClusterPools,
  mockCrises,
  mockEquivalentSuggestions,
  mockImmunityRecords,
  mockMarketplaceItems,
  mockPings,
  mockPoolRecommendations,
  mockRgpTokens,
  mockUnits,
} from "./mock-data";

/**
 * Default to live backend unless explicitly switched to mock mode via NEXT_PUBLIC_USE_MOCK=true.
 */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed.slice(0, -4) : trimmed;
}

export const API_ORIGIN = normalizeOrigin(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://b-uptimerelay.kintree.space",
);
export const API_BASE_URL = `${API_ORIGIN}/api`;
const WS_URL = process.env.NEXT_PUBLIC_WS_URL?.trim() ?? "";
const CHANNEL_NAME = "uptime-relay:events";
const DEFAULT_TIMEOUT_MS = 15_000;
const AI_TIMEOUT_MS = 45_000;

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "offline" | "mock";

export interface SubscribeHandle {
  unsubscribe: () => void;
  getStatus: () => ConnectionStatus;
}

export interface InventoryListParams {
  unitId?: string;
  category?: string;
  excludeUnitId?: string;
}

export interface BillingListParams {
  unitId?: string;
  status?: EscrowPaymentStatus;
}

export class RelayApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 0, code = "API_ERROR", details?: unknown) {
    super(message);
    this.name = "RelayApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function nowIso(): string {
  if (typeof window === "undefined") return "2025-01-01T00:00:00.000Z";
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatValidationDetails(details: unknown): string {
  if (!Array.isArray(details) || details.length === 0) return "";
  const parts = details
    .slice(0, 3)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return "";
      const row = entry as { path?: unknown; message?: unknown };
      const field = Array.isArray(row.path) ? row.path.join(".") : "";
      const msg = typeof row.message === "string" ? row.message : "";
      return field && msg ? `${field}: ${msg}` : msg;
    })
    .filter(Boolean);
  return parts.length > 0 ? ` (${parts.join("; ")})` : "";
}

interface RequestOptions {
  timeoutMs?: number;
  /** When true, hits root API_ORIGIN instead of API_ORIGIN/api */
  root?: boolean;
}

async function getSupabaseAccessToken(): Promise<string | null> {
  if (
    typeof window === "undefined" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  try {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  init?: RequestInit,
  options?: RequestOptions,
): Promise<T> {
  const base = options?.root ? API_ORIGIN : API_BASE_URL;
  const url = `${base}${path}`;
  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const accessToken = await getSupabaseAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (accessToken && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  try {
    const response = await fetch(url, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers,
    });

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await response.json().catch(() => null) : await response.text().catch(() => "");

    if (!response.ok) {
      const payload = (body && typeof body === "object" ? body : null) as
        | { error?: unknown; message?: unknown; code?: unknown; details?: unknown }
        | null;
      const baseMessage =
        typeof payload?.error === "string"
          ? payload.error
          : typeof payload?.message === "string"
            ? payload.message
            : typeof body === "string" && body.trim()
              ? body.slice(0, 180)
              : `HTTP ${response.status} ${response.statusText}`;
      const detailSuffix = formatValidationDetails(payload?.details);
      throw new RelayApiError(
        `${baseMessage}${detailSuffix}`,
        response.status,
        typeof payload?.code === "string" ? payload.code : `HTTP_${response.status}`,
        payload?.details,
      );
    }

    return body as T;
  } catch (error) {
    if (error instanceof RelayApiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new RelayApiError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s`,
        408,
        "TIMEOUT",
      );
    }
    throw new RelayApiError(
      error instanceof Error ? error.message : "Network error reaching UptimeRelay API",
      0,
      "NETWORK_ERROR",
    );
  } finally {
    clearTimeout(timer);
  }
}

function makeEvent(
  type: UptimeEvent["type"],
  payload: UptimeEvent["payload"],
  source: UptimeEvent["source"] = "server",
): UptimeEvent {
  return {
    v: 1,
    id: newId(),
    type,
    at: nowIso(),
    source,
    payload,
  } as UptimeEvent;
}

function normalizeImageUrls(item: Partial<MarketplaceItem>): string[] {
  if (Array.isArray(item.imageUrls)) {
    return item.imageUrls.filter((u): u is string => typeof u === "string" && u.length > 0);
  }
  if (typeof item.rawSnippet === "string" && item.rawSnippet.trim().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(item.rawSnippet);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (u): u is string =>
            typeof u === "string" && (u.startsWith("http") || u.startsWith("data:image/")),
        );
      }
    } catch {
      // Ignore non-JSON raw snippets from handwritten registers.
    }
  }
  return [];
}

function normalizeInventoryItem(
  raw: Partial<MarketplaceItem> & { valid_from?: string; valid_until?: string },
): MarketplaceItem {
  return {
    id: raw.id ?? `inv-${newId()}`,
    unitId: raw.unitId ?? "unknown-unit",
    sellerName: raw.sellerName,
    sku: raw.sku ?? "UNSPECIFIED",
    normalizedSku: raw.normalizedSku,
    partName: raw.partName ?? raw.sku ?? "Unnamed part",
    brand: raw.brand ?? "UNMARKED",
    category: raw.category ?? "OTHER",
    quantity: typeof raw.quantity === "number" ? raw.quantity : undefined,
    estimatedQtyMin: typeof raw.estimatedQtyMin === "number" ? raw.estimatedQtyMin : undefined,
    estimatedQtyMax: typeof raw.estimatedQtyMax === "number" ? raw.estimatedQtyMax : undefined,
    confidenceScore: typeof raw.confidenceScore === "number" ? raw.confidenceScore : undefined,
    lastPurchasedAt: raw.lastPurchasedAt,
    sourceType: raw.sourceType,
    unitPriceInr: typeof raw.unitPriceInr === "number" ? raw.unitPriceInr : 0,
    imageUrls: normalizeImageUrls(raw),
    rawSnippet: raw.rawSnippet,
    validFrom: raw.validFrom ?? raw.valid_from,
    validUntil: raw.validUntil ?? raw.valid_until,
    details: raw.details,
    createdAt: raw.createdAt ?? nowIso(),
  };
}

function leaderboardToUnits(leaderboard: TrustScore[]): Unit[] {
  const baseCoords = [
    { lat: 21.112, lng: 78.981 },
    { lat: 21.119, lng: 78.994 },
    { lat: 21.098, lng: 79.112 },
    { lat: 20.942, lng: 78.965 },
    { lat: 21.121, lng: 79.083 },
    { lat: 21.106, lng: 78.972 },
    { lat: 21.116, lng: 78.989 },
    { lat: 21.072, lng: 79.051 },
    { lat: 21.125, lng: 79.012 },
    { lat: 21.109, lng: 78.997 },
  ];
  return leaderboard
    .filter((entry) => Boolean(entry.unitId || entry.factory))
    .map((entry, idx) => ({
      id: entry.unitId ?? `unit-${idx}`,
      name: entry.unitName ?? entry.factory ?? `Unit ${idx + 1}`,
      status: "ONLINE" as const,
      lastPingAt: null,
      type: entry.type,
      trustScore: entry.trustScore ?? entry.score,
      location: baseCoords[idx % baseCoords.length],
    }));
}

function leaderboardToImmunity(leaderboard: TrustScore[]): ImmunityRecord[] {
  return leaderboard.map((entry, idx) => {
    const score = entry.trustScore ?? entry.score ?? 0;
    const tier: ImmunityRecord["tier"] =
      score >= 90 ? "GOLD" : score >= 75 ? "SILVER" : score >= 50 ? "BRONZE" : "NONE";
    return {
      unitId: entry.unitId ?? `unit-${idx}`,
      unitName: entry.unitName ?? entry.factory ?? `Unit ${idx + 1}`,
      immunityScore: score,
      tier,
      lastEvaluatedAt: nowIso(),
      reasons: [
        entry.type ? `Unit type: ${entry.type.replace(/_/g, " ")}` : "Registered MIDC unit",
        typeof entry.swapsCompleted === "number"
          ? `${entry.swapsCompleted} completed swaps`
          : typeof entry.fulfilled === "number"
            ? `${entry.fulfilled} fulfilled`
            : "Live trust score",
      ],
    };
  });
}

function normalizeUnit(orgRaw: Record<string, unknown>): Unit {
  return {
    id: String(orgRaw.id ?? orgRaw.unitId ?? "org-unknown"),
    name: String(orgRaw.name ?? orgRaw.orgName ?? "Unnamed Organization"),
    status: (orgRaw.status as Unit["status"]) ?? "ONLINE",
    lastPingAt: (orgRaw.lastPingAt as string | null) ?? null,
    type: typeof orgRaw.type === "string" ? orgRaw.type : undefined,
    zone: typeof orgRaw.zone === "string" ? orgRaw.zone : undefined,
    gstin: typeof orgRaw.gstin === "string" ? orgRaw.gstin : undefined,
    phone: typeof orgRaw.phone === "string" ? orgRaw.phone : undefined,
    trustScore: typeof orgRaw.trustScore === "number" ? orgRaw.trustScore : undefined,
  };
}

function normalizeOrgResponse(raw: unknown): OrgEnsureResponse {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (obj.org && typeof obj.org === "object") {
      return {
        org: normalizeUnit(obj.org as Record<string, unknown>),
        created: Boolean(obj.created),
      };
    }
    if (obj.unit && typeof obj.unit === "object") {
      return {
        org: normalizeUnit(obj.unit as Record<string, unknown>),
        created: Boolean(obj.created),
      };
    }
  }
  throw new RelayApiError("Unexpected response from /api/orgs", 500, "INVALID_RESPONSE");
}

function subscribeBroadcastChannel(handler: EventHandler, status: ConnectionStatus): SubscribeHandle {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
    return { unsubscribe: () => {}, getStatus: () => status };
  }
  const channel = new BroadcastChannel(CHANNEL_NAME);
  const listener = (message: MessageEvent<unknown>) => {
    if (isUptimeEvent(message.data)) handler(message.data);
  };
  channel.addEventListener("message", listener);
  return {
    unsubscribe: () => {
      channel.removeEventListener("message", listener);
      channel.close();
    },
    getStatus: () => status,
  };
}

function publishBroadcastChannel(event: UptimeEvent): void {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage(event);
  channel.close();
}

const SEARCH_UNITS: Record<string, CrisisSearchUnit> = {
  "unit-north-01": {
    id: "unit-north-01",
    name: "North Clinic Stores",
    type: "DEALER",
    zone: "HINGNA_MIDC",
    lat: 21.112,
    lng: 79.049,
    trustScore: 94,
  },
  "unit-south-02": {
    id: "unit-south-02",
    name: "Butibori Depot",
    type: "DEALER",
    zone: "HINGNA_MIDC",
    lat: 21.1185,
    lng: 79.026,
    trustScore: 88,
  },
  "unit-east-03": {
    id: "unit-east-03",
    name: "Hingna Rewind Works",
    type: "FABRICATOR",
    zone: "HINGNA_MIDC",
    lat: 21.1065,
    lng: 79.0085,
    trustScore: 76,
  },
};

function mockSearchUnit(unitId: string, fallbackName: string): CrisisSearchUnit {
  return (
    SEARCH_UNITS[unitId] ?? {
      id: unitId,
      name: fallbackName,
      type: "DEALER",
      zone: "HINGNA_MIDC",
      lat: 21.11,
      lng: 79.08,
      trustScore: 80,
    }
  );
}

export interface RelayClient {
  isMock: boolean;
  apiOrigin: string;
  getHealth(): Promise<HealthResponse>;
  getCrises(): Promise<CrisisListResponse>;
  getStorekeeper(unitId: string): Promise<StorekeeperResponse>;
  ingestEvent(input: IngestEventInput): Promise<IngestResponse>;
  getRgp(token: string): Promise<RgpResponse>;
  verifyRgp(token: string): Promise<RgpVerifyResponse>;
  getImmunity(zone?: ClusterZone | string): Promise<ImmunityResponse>;
  getClusterImmunity(zone?: ClusterZone | string): Promise<ClusterImmunityResponse>;
  getClusterRecommendations(zone?: ClusterZone | string): Promise<ClusterRecommendationsResponse>;
  createClusterPool(
    input: CreateClusterPoolInput,
  ): Promise<{ pool: ClusterImmunityResponse["pools"][number] }>;
  searchCrisis(input: CrisisSearchRequest): Promise<CrisisSearchResponse>;
  getPingCandidates(crisisId: string, unitIds?: string[]): Promise<PingCandidatesResponse>;
  broadcastPing(crisisId: string, input: BroadcastPingRequest): Promise<BroadcastPingResponse>;
  respondToPing(pingId: string, input: PingRespondRequest): Promise<PingRespondResponse>;
  uploadShelfPhoto(input: UploadShelfPhotoRequest): Promise<UploadShelfPhotoResponse>;
  createSwap(input: CreateSwapRequest): Promise<SwapResponse>;
  transitionSwap(swapId: string, input: TransitionSwapRequest): Promise<SwapResponse>;
  inspectArrival(swapId: string, input: InspectArrivalRequest): Promise<InspectArrivalResponse>;
  rejectUnsafeSwap(swapId: string, input: RejectUnsafeRequest): Promise<RejectUnsafeResponse>;
  confirmDelivery(swapId: string, input: ConfirmDeliveryRequest): Promise<ConfirmDeliveryResponse>;
  resolveBurnIn(swapId: string, input: ResolveBurnInRequest): Promise<ResolveBurnInResponse>;
  createPaymentOrder(swapId: string): Promise<CreatePaymentOrderResponse>;
  verifyPayment(swapId: string, input: VerifyPaymentRequest): Promise<VerifyPaymentResponse>;
  generateRgp(swapId: string): Promise<GenerateRgpResponse>;
  suggestEquivalent(swapId: string): Promise<SuggestEquivalentResponse>;
  listEquivalentSuggestions(): Promise<EquivalentSuggestionsResponse>;
  approveEquivalentSuggestion(id: string): Promise<ApproveEquivalentResponse>;
  ingestInventory(input: InventoryIngestRequest): Promise<InventoryIngestResponse>;
  ensureOrg(input: OrgEnsureRequest): Promise<OrgEnsureResponse>;
  getMyOrg(): Promise<OrgResponse>;
  updateOrg(orgId: string, input: OrgUpdateRequest): Promise<OrgResponse>;
  listInventory(params?: InventoryListParams): Promise<InventoryListResponse>;
  createInventory(input: CreateInventoryInput): Promise<CreateInventoryResponse>;
  updateInventory(itemId: string, input: UpdateInventoryInput): Promise<{ item: MarketplaceItem }>;
  deleteInventory(itemId: string): Promise<{ deleted: boolean }>;
  orderPart(input: OrderPartRequest): Promise<OrderPartResponse>;
  listBillings(params?: BillingListParams): Promise<BillingListResponse>;
  getBilling(id: string): Promise<BillingDetailResponse>;
  verifyRgpReturn(
    token: string,
    input: VerifyRgpReturnRequest,
  ): Promise<VerifyRgpReturnResponse>;
  resetDemo(secret?: string): Promise<{ ok: boolean; resetAt?: string; message?: string }>;
  subscribe(handler: EventHandler): SubscribeHandle;
  publish(event: UptimeEvent): void;
}

const mockSwapStore = new Map<string, MarketplaceSwap>();
const mockRgpToSwap = new Map<string, string>();

const MOCK_BILLINGS: BillingTransaction[] = [
  {
    id: "txn-mock-1001",
    invoiceNumber: "UR-INV-2026-1001",
    swapId: "SWAP-4471",
    rgpToken: "RGP-DEMO-7F3A",
    sku: "SKF-6205-2RS",
    partName: "Deep Groove Ball Bearing 6205-2RS",
    quantity: 1,
    direction: "BORROWED",
    swapStatus: "COMPLETED",
    paymentStatus: "CAPTURED",
    razorpayOrderId: "order_Q1demo0001",
    razorpayPaymentId: "pay_demo_7f3a_cap",
    escrowBreakdown: computeEscrowBreakdown(1450, "BORROW_REPLACE"),
    buyer: {
      unitId: "unit-north-01",
      name: "Nagpur Agro Industries",
      gstin: "27AAACN1234F1Z5",
      zone: "HINGNA_MIDC",
    },
    seller: {
      unitId: "unit-south-02",
      name: "Butibori Depot",
      gstin: "27AAICB5678K1Z2",
      zone: "BUTIBORI_MIDC",
    },
    createdAt: "2026-12-23T09:15:00.000Z",
    authorizedAt: "2026-12-23T09:16:10.000Z",
    capturedAt: "2026-12-23T09:42:05.000Z",
    settledAt: "2026-12-23T09:42:05.000Z",
  },
  {
    id: "txn-mock-1002",
    invoiceNumber: "UR-INV-2026-1002",
    swapId: "swp_demo_8820",
    rgpToken: "RGP-MOCK-8820",
    sku: "VFD-3P-5HP",
    partName: "3-phase VFD 5HP",
    quantity: 1,
    direction: "BOUGHT",
    swapStatus: "RGP_ISSUED",
    paymentStatus: "AUTHORIZED",
    razorpayOrderId: "order_Q1demo0002",
    razorpayPaymentId: "pay_demo_8820_auth",
    escrowBreakdown: computeEscrowBreakdown(18_500, "DIRECT_BUY"),
    buyer: {
      unitId: "unit-north-01",
      name: "Nagpur Agro Industries",
      gstin: "27AAACN1234F1Z5",
      zone: "HINGNA_MIDC",
    },
    seller: {
      unitId: "unit_maharashtra_forge",
      name: "Maharashtra Forge",
      gstin: "27AAECM4321P1Z8",
      zone: "HINGNA_MIDC",
    },
    createdAt: "2026-12-24T08:10:00.000Z",
    authorizedAt: "2026-12-24T08:11:30.000Z",
    capturedAt: null,
    settledAt: null,
  },
  {
    id: "txn-mock-1003",
    invoiceNumber: "UR-INV-2026-1003",
    swapId: "swp_demo_9104",
    rgpToken: null,
    sku: "SEAL-25-40-7",
    partName: "Rotary shaft seal 25x40x7",
    quantity: 2,
    direction: "BORROWED",
    swapStatus: "CONFIRMED",
    paymentStatus: "PENDING",
    razorpayOrderId: null,
    razorpayPaymentId: null,
    escrowBreakdown: computeEscrowBreakdown(840, "BORROW_REPLACE"),
    buyer: {
      unitId: "unit-north-01",
      name: "Nagpur Agro Industries",
      gstin: "27AAACN1234F1Z5",
      zone: "HINGNA_MIDC",
    },
    seller: {
      unitId: "unit_hingna_cnc",
      name: "Hingna Rewind Works",
      gstin: "27AABCH8765R1Z9",
      zone: "HINGNA_MIDC",
    },
    createdAt: "2026-12-24T13:20:00.000Z",
    authorizedAt: null,
    capturedAt: null,
    settledAt: null,
  },
  {
    id: "txn-mock-1004",
    invoiceNumber: "UR-INV-2026-1004",
    swapId: "swp_demo_7712",
    rgpToken: "RGP-MOCK-7712",
    sku: "PLC-DI-16",
    partName: "PLC digital input module 16ch",
    quantity: 1,
    direction: "BOUGHT",
    swapStatus: "RGP_ISSUED",
    paymentStatus: "SIMULATED",
    razorpayOrderId: null,
    razorpayPaymentId: "pay_sim_7712",
    escrowBreakdown: computeEscrowBreakdown(22_400, "DIRECT_BUY"),
    buyer: {
      unitId: "unit-north-01",
      name: "Nagpur Agro Industries",
      gstin: "27AAACN1234F1Z5",
      zone: "HINGNA_MIDC",
    },
    seller: {
      unitId: "unit_butibori_depot",
      name: "Butibori Depot",
      gstin: "27AAICB5678K1Z2",
      zone: "BUTIBORI_MIDC",
    },
    createdAt: "2026-12-22T15:45:00.000Z",
    authorizedAt: "2026-12-22T15:46:00.000Z",
    capturedAt: null,
    settledAt: null,
  },
];

function buildBillingSummary(transactions: BillingTransaction[]): BillingSummary {
  let pendingCount = 0;
  let authorizedCount = 0;
  let capturedCount = 0;
  let simulatedCount = 0;
  let escrowHeldInr = 0;
  let pendingAmountInr = 0;
  let settledAmountInr = 0;

  for (const txn of transactions) {
    const total = txn.escrowBreakdown.totalInr;
    if (txn.paymentStatus === "PENDING") {
      pendingCount += 1;
      pendingAmountInr += total;
    } else if (txn.paymentStatus === "AUTHORIZED") {
      authorizedCount += 1;
      escrowHeldInr += total;
    } else if (txn.paymentStatus === "CAPTURED") {
      capturedCount += 1;
      settledAmountInr += total;
    } else if (txn.paymentStatus === "SIMULATED") {
      simulatedCount += 1;
      escrowHeldInr += total;
    } else if (txn.paymentStatus === "VOIDED_REFUNDED") {
      // Voided/refunded escrows are excluded from spent/held/pending totals.
    }
  }

  return {
    totalCount: transactions.length,
    pendingCount,
    authorizedCount,
    capturedCount,
    simulatedCount,
    totalSpentInr: settledAmountInr + escrowHeldInr,
    escrowHeldInr,
    pendingAmountInr,
    settledAmountInr,
  };
}

function getAllMockBillings(): BillingTransaction[] {
  const fromSwaps: BillingTransaction[] = Array.from(mockSwapStore.values()).map(
    (swap, idx) => {
      const breakdown =
        swap.escrowBreakdown ??
        computeEscrowBreakdown(swap.partMrpInr, "BORROW_REPLACE", swap.bountyInr);
      const rgpEntry = Array.from(mockRgpToSwap.entries()).find(
        ([, sId]) => sId === swap.id,
      );
      return {
        id: `txn-${swap.id}`,
        invoiceNumber: `UR-INV-LIVE-${String(idx + 1).padStart(4, "0")}`,
        swapId: swap.id,
        rgpToken: rgpEntry?.[0] ?? null,
        sku: swap.sku,
        partName: swap.sku,
        quantity: 1,
        direction: breakdown.swapMode === "DIRECT_BUY" ? "BOUGHT" : "BORROWED",
        swapStatus: swap.status,
        paymentStatus: swap.paymentStatus ?? "PENDING",
        razorpayOrderId: swap.razorpayOrderId ?? null,
        razorpayPaymentId: swap.razorpayPaymentId ?? null,
        escrowBreakdown: breakdown,
        buyer: {
          unitId: swap.borrowerUnitId ?? swap.buyerUnitId ?? "unit-north-01",
          name: swap.borrowerUnitId ?? swap.buyerUnitId ?? "Factory A",
          zone: "HINGNA_MIDC",
        },
        seller: {
          unitId: swap.lenderUnitId ?? swap.sellerUnitId ?? "unit-south-02",
          name: swap.lenderUnitId ?? swap.sellerUnitId ?? "Lending Unit",
          zone: "BUTIBORI_MIDC",
        },
        createdAt: swap.createdAt,
        authorizedAt:
          swap.paymentStatus === "AUTHORIZED" ||
          swap.paymentStatus === "CAPTURED" ||
          swap.paymentStatus === "SIMULATED"
            ? swap.createdAt
            : null,
        capturedAt: swap.paymentStatus === "CAPTURED" ? nowIso() : null,
        settledAt: swap.paymentStatus === "CAPTURED" ? nowIso() : null,
      };
    },
  );
  return [...fromSwaps.reverse(), ...MOCK_BILLINGS];
}

const mockClient: RelayClient = {
  isMock: true,
  apiOrigin: "mock://local",

  async getHealth() {
    return { uptime: 0, message: "Mock", date: nowIso() };
  },

  async getCrises() {
    return clone({
      crises: mockCrises,
      units: mockUnits,
      generatedAt: nowIso(),
    });
  },

  async getStorekeeper(unitId) {
    const unit = mockUnits.find((item) => item.id === unitId);
    if (!unit) throw new RelayApiError(`Unknown unit: ${unitId}`, 404, "NOT_FOUND");
    return clone({
      unit,
      recentPings: mockPings[unitId] ?? [],
      activeCrises: mockCrises.filter(
        (crisis) => crisis.status === "ACTIVE" && crisis.affectedUnitIds.includes(unitId),
      ),
    });
  },

  async ingestEvent(input) {
    const eventId = `evt-${newId()}`;
    const unit = mockUnits.find((item) => item.id === input.unitId);
    if (input.type === "PING" && unit) {
      const ping = {
        id: eventId,
        unitId: input.unitId,
        at: input.observedAt ?? nowIso(),
        source: "AGENT" as const,
        note: typeof input.payload.note === "string" ? input.payload.note : undefined,
      };
      mockPings[input.unitId] = [ping, ...(mockPings[input.unitId] ?? [])];
      unit.lastPingAt = ping.at;
      mockClient.publish(makeEvent("unit.ping", { ping, unit }, "mock"));
    }
    if (input.type === "STATUS_REPORT" && unit) {
      const next = input.payload.status as typeof unit.status;
      if (next && next !== unit.status) {
        const previous = unit.status;
        unit.status = next;
        mockClient.publish(
          makeEvent(
            "unit.status_changed",
            { unitId: unit.id, previous, next, at: nowIso() },
            "mock",
          ),
        );
      }
    }
    return clone({ accepted: true, eventId, receivedAt: nowIso() });
  },

  async getRgp(token) {
    const match = mockRgpTokens.find((item) => item.token === token);
    if (!match) throw new RelayApiError(`Unknown or invalid token: ${token}`, 404, "NOT_FOUND");
    const unit = mockUnits.find((item) => item.id === match.unitId) ?? null;
    return clone({ token: match, unit });
  },

  async verifyRgp(token) {
    const match = mockRgpTokens.find((item) => item.token === token);
    if (!match) {
      return { verified: false, message: "Invalid or unknown RGP token" };
    }
    const linkedSwapId = mockRgpToSwap.get(token);
    const linkedSwap = linkedSwapId ? mockSwapStore.get(linkedSwapId) : undefined;
    let paymentStatus: EscrowPaymentStatus = linkedSwap?.paymentStatus ?? "AUTHORIZED";
    let razorpayPaymentId: string | null =
      linkedSwap?.razorpayPaymentId ?? `pay_mock_${token.slice(-6).toLowerCase()}`;
    const escrowBreakdown: EscrowBreakdown =
      linkedSwap?.escrowBreakdown ?? computeEscrowBreakdown(1450, "BORROW_REPLACE");

    if (linkedSwap) {
      const isUsedPart = linkedSwap.partCondition === "USED_NO_PAPERS";
      if (
        !isUsedPart &&
        (linkedSwap.paymentStatus === "AUTHORIZED" || linkedSwap.paymentStatus === "PENDING")
      ) {
        linkedSwap.paymentStatus = "CAPTURED";
        linkedSwap.status = "COMPLETED";
        paymentStatus = "CAPTURED";
        mockSwapStore.set(linkedSwap.id, linkedSwap);
      } else if (isUsedPart) {
        paymentStatus = linkedSwap.paymentStatus ?? "AUTHORIZED";
      }
      razorpayPaymentId = linkedSwap.razorpayPaymentId ?? razorpayPaymentId;
    } else if (token === "RGP-DEMO-7F3A") {
      paymentStatus = "CAPTURED";
      razorpayPaymentId = "pay_demo_7f3a_cap";
    }

    if (typeof window !== "undefined") {
      mockClient.publish(
        makeEvent(
          "payment.updated",
          {
            swapId: linkedSwap?.id ?? "SWAP-4471",
            rgpToken: token,
            paymentStatus,
            razorpayPaymentId,
            escrowBreakdown,
            burnInStatus: linkedSwap?.burnInStatus,
            inspectionStatus: linkedSwap?.inspectionStatus,
          },
          "mock",
        ),
      );
    }

    return clone({
      verified: true,
      gatePass: {
        ...match,
        swapId: linkedSwap?.id ?? "SWAP-4471",
        sku: match.authorizedItems[0]?.sku,
        partName: match.authorizedItems[0]?.name,
        quantity: match.authorizedItems[0]?.quantity,
      },
      swap: linkedSwap
        ? {
            id: linkedSwap.id,
            status: linkedSwap.status,
            sku: linkedSwap.sku,
            partMrpInr: linkedSwap.partMrpInr,
            bountyInr: linkedSwap.bountyInr,
            escrowInr: linkedSwap.escrowInr,
            borrowerUnitId: linkedSwap.borrowerUnitId,
            lenderUnitId: linkedSwap.lenderUnitId,
            partCondition: linkedSwap.partCondition,
            provenanceNote: linkedSwap.provenanceNote ?? null,
            machineRiskExposureInr: linkedSwap.machineRiskExposureInr,
            inspectionStatus: linkedSwap.inspectionStatus,
            inspectionResult: linkedSwap.inspectionResult ?? null,
            burnInStatus: linkedSwap.burnInStatus,
            burnInEndsAt: linkedSwap.burnInEndsAt ?? null,
            paymentStatus,
            razorpayPaymentId,
          }
        : undefined,
      paymentStatus,
      razorpayPaymentId,
      escrowBreakdown,
    });
  },

  async getImmunity() {
    return clone({
      records: mockImmunityRecords,
      generatedAt: nowIso(),
    });
  },

  async getClusterImmunity(zone = "HINGNA_MIDC") {
    return clone({
      zone,
      pools: mockClusterPools,
      recommendations: mockPoolRecommendations,
      leaderboard: TRUST_SCORES,
      records: mockImmunityRecords,
    });
  },

  async getClusterRecommendations(zone = "HINGNA_MIDC") {
    return clone({ zone, recommendations: mockPoolRecommendations });
  },

  async createClusterPool(input) {
    const pool = {
      id: `pool-${newId()}`,
      zone: input.zone,
      sku: input.sku,
      partName: input.partName,
      category: input.category,
      affectedUnitsCount: input.affectedUnitsCount,
      breakdownsLast90Days: input.breakdownsLast90Days,
      unitCostInr: input.unitCostInr,
      perUnitContributionInr: input.perUnitContributionInr,
      anchorDealerUnitId: input.anchorDealerUnitId,
      anchorDealerName: input.anchorDealerName,
      estimatedDispatchMinutes: input.estimatedDispatchMinutes ?? 20,
      isActive: true,
    };
    mockClusterPools.push(pool);
    const index = mockPoolRecommendations.findIndex((item) => item.sku === input.sku);
    if (index >= 0) mockPoolRecommendations.splice(index, 1);
    return clone({ pool });
  },

  async searchCrisis(input) {
    const query = input.querySku?.trim() ?? "";
    const matched = matchCatalog(query);
    const catalogItem = matched[0];
    const hasPhoto = Boolean(input.imageBase64);
    const chosen =
      catalogItem ??
      (hasPhoto
        ? {
            sku: "SKF-6205-2RS",
            name: "Deep Groove Ball Bearing 6205-2RS",
            aliases: [],
            specTags: ["25mm bore", "52mm OD", "2RS seal"],
            oemWaitHours: 72,
            mrp: 650,
          }
        : null);
    const hourlyCost = input.hourlyDowntimeCostInr ?? 25_000;
    const oemHours = input.oemLeadTimeHours ?? chosen?.oemWaitHours ?? 72;
    const baseResults = chosen
      ? RESCUE_RESULTS.filter((result) =>
          result.sku.includes(chosen.sku.split("-")[0] ?? ""),
        )
      : [];
    const results = baseResults.length > 0 ? baseResults : RESCUE_RESULTS;
    const requestedSku = chosen?.sku ?? "UNKNOWN-PHOTO-PART";
    const options = results.map((result) => {
      const unit = mockSearchUnit(result.unitId, result.unitName);
      const distanceKm = Number(
        haversineKm(FACTORY_A.location, { lat: unit.lat, lng: unit.lng }).toFixed(1),
      );
      const etaMinutes = estimateEtaMinutes(distanceKm);
      const partCostInr = chosen?.mrp ?? result.bounty * 3;
      const totalCrisisCostInr =
        partCostInr + result.bounty + (etaMinutes / 60) * hourlyCost;
      const oemWaitCostInr = hourlyCost * oemHours;
      return {
        tier: result.tier,
        unit,
        matchedSku: result.sku,
        partName: result.name,
        brand: result.tier === 1 ? "SKF" : result.tier === 2 ? "SKF Equivalent" : "Local",
        distanceKm,
        etaMinutes,
        partCostInr,
        bountyInr: result.bounty,
        totalCrisisCostInr: Math.round(totalCrisisCostInr),
        oemWaitCostInr: Math.round(oemWaitCostInr),
        savingsInr: Math.round(oemWaitCostInr - totalCrisisCostInr),
        confidenceScore: result.confidence / 100,
        equivalenceNote:
          result.tier === 2 ? "Cross-brand fit verified by ghost inventory" : null,
      };
    });
    return clone({
      crisis: {
        id: mockCrises.find((crisis) => crisis.status === "ACTIVE")?.id ?? "crisis-flood-01",
        requestingUnitId: input.requestingUnitId,
        requestedSku,
        partDescription: input.partDescription ?? chosen?.name ?? "Photo-based part identification",
        category: input.category ?? chosen?.sku.split("-")[0] ?? "OTHER",
        hourlyDowntimeCostInr: hourlyCost,
        oemLeadTimeHours: oemHours,
        status: "OPEN",
        createdAt: nowIso(),
        resolvedAt: null,
      },
      aiExtraction: hasPhoto
        ? {
            extractedSku: requestedSku,
            partName: chosen?.name ?? "Unmarked industrial bearing",
            brand: chosen?.sku.startsWith("SKF") ? "SKF" : "UNMARKED",
            category: input.category ?? "BEARING",
            specs: { boreMm: 25, odMm: 52, widthMm: 15 },
            confidence: 0.94,
          }
        : null,
      options,
      summary: {
        exactMatches: options.filter((option) => option.tier === 1).length,
        equivalentMatches: options.filter((option) => option.tier === 2).length,
        fabricationMatches: options.filter((option) => option.tier === 3).length,
        bestSavingsInr: Math.max(...options.map((option) => option.savingsInr), 0),
      },
    });
  },

  async getPingCandidates(crisisId, unitIds) {
    const candidates = mockUnits
      .map((unit, index) => {
        const trustScore = [94, 88, 76][index] ?? 70;
        const confirmations = 2 - (index % 3);
        const onlineBoost = unit.status === "ONLINE" ? 0.08 : unit.status === "DEGRADED" ? 0.02 : 0;
        const acceptanceScore = Math.min(
          0.97,
          (trustScore / 100) * 0.74 + confirmations * 0.045 + onlineBoost,
        );
        return {
          unitId: unit.id,
          unitName: unit.name,
          acceptanceScore: Number(acceptanceScore.toFixed(2)),
          estimatedResponseMinutes: [8, 14, 26][index] ?? 30,
          trustScore,
          reason: `Trust ${trustScore}/100 · ${confirmations}/2 recent pings confirmed · ${onlineBoost > 0.05 ? "Day shift active" : "Shift coverage limited"}`,
        };
      })
      .filter((candidate) => !unitIds || unitIds.includes(candidate.unitId))
      .sort((a, b) => b.acceptanceScore - a.acceptanceScore);
    return clone({ crisisId, rankedTargets: candidates });
  },

  async broadcastPing(crisisId, input) {
    const { rankedTargets } = await mockClient.getPingCandidates(
      crisisId,
      input.targetUnitIds,
    );
    const createdAt = nowIso();
    const expiresAt = new Date(new Date(createdAt).getTime() + 60_000).toISOString();
    const pings = rankedTargets.map((target, index) => ({
      id: `png-${newId()}-${index}`,
      crisisId,
      targetUnitId: target.unitId,
      sku: input.sku,
      tier: input.tier,
      bountyInr: input.bountyInr,
      status: "SENT",
      verificationPhotoUrl: null,
      respondedAt: null,
      expiresAt,
      createdAt,
    }));
    for (const target of rankedTargets) {
      const unit = mockUnits.find((item) => item.id === target.unitId);
      if (!unit) continue;
      mockClient.publish(
        makeEvent(
          "unit.ping",
          {
            ping: {
              id: pings[rankedTargets.indexOf(target)]?.id ?? `ping-${newId()}`,
              unitId: unit.id,
              at: createdAt,
              source: "SYSTEM",
              note: `${input.partName ?? input.sku} · ₹${input.bountyInr} bounty`,
            },
            unit: {
              id: unit.id,
              name: unit.name,
              status: unit.status,
              lastPingAt: createdAt,
            },
          },
          "mock",
        ),
      );
    }
    return clone({ crisisId, pings, rankedTargets, expiresInSeconds: 60 });
  },

  async respondToPing(pingId, input) {
    const now = nowIso();
    const partCondition = input.partCondition ?? "NEW_WITH_PAPERS";
    const provenanceNote =
      partCondition === "USED_NO_PAPERS" ? (input.provenanceNote ?? null) : null;
    const isUsed = partCondition === "USED_NO_PAPERS";
    const inspectionStatus = isUsed ? ("PENDING_QUARANTINE" as const) : ("NOT_REQUIRED" as const);
    const swap: MarketplaceSwap | null =
      input.status === "YES_IN_STOCK"
        ? {
            id: `swp_${newId()}`,
            pingId,
            borrowerUnitId: "unit-north-01",
            lenderUnitId: input.unitId,
            sku: "BRG-6205ZZ",
            status: "CONFIRMED",
            partMrpInr: 1450,
            bountyInr: 218,
            escrowInr: 1668,
            tier: 1,
            createdAt: now,
            paymentStatus: "PENDING",
            partCondition,
            provenanceNote,
            machineRiskExposureInr: isUsed ? 2_500_000 : undefined,
            inspectionStatus,
            inspectionResult: null,
            burnInStatus: "NONE",
            burnInEndsAt: null,
          }
        : null;
    if (swap) {
      mockSwapStore.set(swap.id, swap);
    }
    return clone({
      ping: {
        id: pingId,
        crisisId: "crisis-flood-01",
        targetUnitId: input.unitId,
        sku: "BRG-6205ZZ",
        tier: 1,
        bountyInr: 218,
        status: input.status,
        verificationPhotoUrl: input.verificationPhotoUrl ?? null,
        respondedAt: now,
        expiresAt: now,
        createdAt: now,
      },
      swap,
      partCondition,
      provenanceNote,
      inspectionStatus,
      burnInStatus: "NONE",
    });
  },

  async uploadShelfPhoto(input) {
    return { photoUrl: input.imageBase64, pingId: input.pingId };
  },

  async createSwap(input) {
    const escrowBreakdown = computeEscrowBreakdown(
      input.partMrpInr,
      "BORROW_REPLACE",
      input.bountyInr,
    );
    const partCondition = input.partCondition ?? "NEW_WITH_PAPERS";
    const isUsed = partCondition === "USED_NO_PAPERS";
    const swap: MarketplaceSwap = {
      id: `swp_${newId()}`,
      crisisId: input.crisisId,
      pingId: input.pingId,
      borrowerUnitId: input.borrowerUnitId,
      lenderUnitId: input.lenderUnitId,
      sku: input.sku,
      status: "CONFIRMED",
      partMrpInr: escrowBreakdown.partMrpInr,
      bountyInr: escrowBreakdown.bountyInr,
      escrowInr: escrowBreakdown.totalInr,
      tier: input.tier,
      createdAt: nowIso(),
      paymentStatus: "PENDING",
      razorpayOrderId: null,
      razorpayPaymentId: null,
      escrowBreakdown,
      partCondition,
      provenanceNote: isUsed ? (input.provenanceNote ?? null) : null,
      machineRiskExposureInr: isUsed ? (input.machineRiskExposureInr ?? 2_500_000) : undefined,
      inspectionStatus: isUsed ? "PENDING_QUARANTINE" : "NOT_REQUIRED",
      inspectionResult: null,
      burnInStatus: "NONE",
      burnInEndsAt: null,
    };
    mockSwapStore.set(swap.id, swap);
    return clone({ swap });
  },

  async transitionSwap(swapId, input) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ?? computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE");
    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "BRG-6205ZZ",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: nowIso(),
      }),
      status: input.nextStatus,
      escrowBreakdown,
    };
    mockSwapStore.set(swapId, swap);
    return clone({ swap });
  },

  async inspectArrival(swapId, input) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    const checkedCount = [
      input.checklist.smoothSpin,
      input.checklist.dimensionsMatch,
      input.checklist.sealsIntact,
    ].filter(Boolean).length;
    const otpUnlocked = checkedCount >= 2;
    const verdict: InspectionResult["verdict"] =
      checkedCount === 3
        ? "CAUTION_DERATE"
        : checkedCount === 2
          ? "CAUTION_DERATE"
          : "REJECT_UNSAFE";
    const visualScore = checkedCount === 3 ? 84 : checkedCount === 2 ? 71 : 42;
    const findings: string[] = [];
    if (input.imageBase64) {
      findings.push(
        otpUnlocked
          ? "Vision AI scan: no hairline housing fractures or severe scoring detected."
          : "Vision AI scan: elevated surface wear detected on contact raceway.",
      );
    } else {
      findings.push("Manual checklist inspection recorded (no arrival photo attached).");
    }
    findings.push(
      input.checklist.smoothSpin
        ? "Bearing rotation smooth; zero abnormal radial/axial shaft play."
        : "Rough hand-spin / suspected bearing play flagged.",
    );
    findings.push(
      input.checklist.dimensionsMatch
        ? "Outer/inner bore tolerances match mounting specification."
        : "Dimensional mismatch flagged during micrometer check.",
    );
    findings.push(
      input.checklist.sealsIntact
        ? "Seals & housing clear of thermal discoloration or cracks."
        : "Seal wear or heat-mark discoloration noted — high seizure risk.",
    );

    const certSuffix = swapId.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase() || "BRIDGE";
    const inspectionResult: InspectionResult = {
      verdict,
      visualScore,
      findings,
      checklist: input.checklist,
      liabilitySignedBy: input.liabilitySignedBy.trim() || "Rajesh Deshmukh (Maintenance Head)",
      inspectedAt: nowIso(),
      provenanceCertId: `UR-PROV-${certSuffix}`,
      deratingAdvisory: {
        maxLoadPercent: 70,
        checkTempEveryHrs: 4,
        mandatorySwapOutHrs: 48,
        note: "Operate under 48h limp-mode bridge. New OEM replacement auto-ordered for swap-out.",
      },
    };

    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "SKF-6205-2RS",
        status: "RGP_ISSUED",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: nowIso(),
        paymentStatus: "AUTHORIZED",
        escrowBreakdown,
      }),
      partCondition: "USED_NO_PAPERS",
      machineRiskExposureInr: input.machineRiskExposureInr,
      inspectionStatus: otpUnlocked ? "PASSED_BRIDGE" : "REJECTED_UNSAFE",
      inspectionResult,
    };
    mockSwapStore.set(swapId, swap);
    return clone({ swap, inspectionResult, otpUnlocked });
  },

  async rejectUnsafeSwap(swapId) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "SKF-6205-2RS",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: nowIso(),
        escrowBreakdown,
      }),
      status: "CANCELLED",
      paymentStatus: "VOIDED_REFUNDED",
      partCondition: "USED_NO_PAPERS",
      inspectionStatus: "REJECTED_UNSAFE",
      burnInStatus: "FAILED_VOIDED",
    };
    mockSwapStore.set(swapId, swap);

    mockClient.publish(
      makeEvent(
        "payment.updated",
        {
          swapId: swap.id,
          paymentStatus: "VOIDED_REFUNDED",
          razorpayPaymentId: swap.razorpayPaymentId ?? null,
          escrowBreakdown,
          inspectionStatus: "REJECTED_UNSAFE",
          burnInStatus: "FAILED_VOIDED",
        },
        "mock",
      ),
    );

    return clone({
      swap,
      paymentStatus: "VOIDED_REFUNDED",
      trustPenaltyApplied: 8,
      backupPingTriggered: true,
      backupUnit: {
        id: "unit-east-03",
        name: "Hingna Rewind Works",
        etaMinutes: 22,
      },
    });
  },

  async confirmDelivery(swapId, input) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    const isUsed = existing?.partCondition === "USED_NO_PAPERS";
    if (isUsed && existing?.inspectionStatus === "PENDING_QUARANTINE") {
      throw new RelayApiError(
        "Quarantine inspection required before unlocking Delivery OTP.",
        409,
        "QUARANTINE_REQUIRED",
      );
    }
    if (isUsed && existing?.inspectionStatus === "REJECTED_UNSAFE") {
      throw new RelayApiError(
        "Part failed quarantine inspection and cannot be confirmed.",
        409,
        "PART_REJECTED",
      );
    }
    if (!/^\d{6}$/.test(input.otp.trim())) {
      throw new RelayApiError("Enter a valid 6-digit Delivery OTP.", 400, "INVALID_OTP");
    }

    const burnInStatus: BurnInStatus = isUsed ? "HOLD_24H_ACTIVE" : "NONE";
    const burnInEndsAt = isUsed
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      : null;
    const paymentStatus: EscrowPaymentStatus = isUsed
      ? "AUTHORIZED"
      : "CAPTURED";

    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "SKF-6205-2RS",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: nowIso(),
        escrowBreakdown,
      }),
      status: isUsed ? "RGP_ISSUED" : "COMPLETED",
      paymentStatus,
      burnInStatus,
      burnInEndsAt,
    };
    mockSwapStore.set(swapId, swap);

    mockClient.publish(
      makeEvent(
        "payment.updated",
        {
          swapId: swap.id,
          paymentStatus,
          razorpayPaymentId: swap.razorpayPaymentId ?? null,
          escrowBreakdown,
          burnInStatus,
          inspectionStatus: swap.inspectionStatus,
        },
        "mock",
      ),
    );

    return clone({
      swap,
      paymentStatus,
      burnInStatus,
      burnInEndsAt,
      verified: true,
      message: isUsed
        ? "48h Limp-Mode Bridge active. Escrow held in 24h Burn-In."
        : "Delivery OTP verified. Escrow captured and released.",
    });
  },

  async resolveBurnIn(swapId, input) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    const isSafe = input.outcome === "SAFE_RELEASE";
    const paymentStatus: EscrowPaymentStatus = isSafe ? "CAPTURED" : "VOIDED_REFUNDED";
    const burnInStatus: BurnInStatus = isSafe ? "RELEASED_SAFE" : "FAILED_VOIDED";

    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "SKF-6205-2RS",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: nowIso(),
        escrowBreakdown,
      }),
      status: isSafe ? "COMPLETED" : "CANCELLED",
      paymentStatus,
      burnInStatus,
    };
    mockSwapStore.set(swapId, swap);

    mockClient.publish(
      makeEvent(
        "payment.updated",
        {
          swapId: swap.id,
          paymentStatus,
          razorpayPaymentId: swap.razorpayPaymentId ?? null,
          escrowBreakdown,
          burnInStatus,
          inspectionStatus: swap.inspectionStatus,
        },
        "mock",
      ),
    );

    return clone({
      swap,
      paymentStatus,
      burnInStatus,
    });
  },

  async createPaymentOrder(swapId) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    if (existing) {
      existing.escrowBreakdown = escrowBreakdown;
      existing.escrowInr = escrowBreakdown.totalInr;
      mockSwapStore.set(swapId, existing);
    }
    return clone({
      mode: "SIMULATED",
      orderId: null,
      amountPaise: escrowBreakdown.totalInr * 100,
      currency: "INR",
      keyId: null,
      escrowBreakdown,
    });
  },

  async verifyPayment(swapId, input) {
    const existing = mockSwapStore.get(swapId);
    const escrowBreakdown =
      existing?.escrowBreakdown ??
      computeEscrowBreakdown(existing?.partMrpInr ?? 1450, "BORROW_REPLACE", existing?.bountyInr);
    const isSimulated = "simulate" in input;
    const paymentStatus: EscrowPaymentStatus = isSimulated ? "SIMULATED" : "AUTHORIZED";
    const razorpayPaymentId = isSimulated
      ? `pay_sim_${swapId.slice(-6).replace(/[^a-zA-Z0-9]/g, "")}`
      : input.razorpay_payment_id;
    const now = nowIso();
    const token = `RGP-MOCK-${swapId.slice(-4).toUpperCase()}`;

    const swap: MarketplaceSwap = {
      ...(existing ?? {
        id: swapId,
        sku: "SKF-6205-2RS",
        partMrpInr: escrowBreakdown.partMrpInr,
        bountyInr: escrowBreakdown.bountyInr,
        escrowInr: escrowBreakdown.totalInr,
        tier: 1,
        createdAt: now,
      }),
      status: "RGP_ISSUED",
      paymentStatus,
      razorpayPaymentId,
      escrowInr: escrowBreakdown.totalInr,
      escrowBreakdown,
    };
    mockSwapStore.set(swapId, swap);
    mockRgpToSwap.set(token, swapId);

    const existingPass = mockRgpTokens.find((item) => item.token === token);
    if (!existingPass) {
      mockRgpTokens.unshift({
        token,
        unitId: swap.lenderUnitId ?? "unit-south-02",
        crisisId: swap.crisisId,
        recipientName: swap.borrowerUnitId ?? "Factory A",
        authorizedItems: [
          {
            sku: swap.sku,
            name: swap.sku,
            quantity: 1,
            unit: "pcs",
          },
        ],
        issuedAt: now,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        redeemedAt: null,
        status: "ACTIVE",
      });
    }

    mockClient.publish(
      makeEvent(
        "payment.updated",
        {
          swapId: swap.id,
          rgpToken: token,
          paymentStatus,
          razorpayPaymentId,
          escrowBreakdown,
        },
        "mock",
      ),
    );

    return clone({
      swap,
      rgp: {
        token,
        swapId: swap.id,
        status: "ACTIVE",
        issuedAt: now,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      paymentStatus,
      escrowBreakdown,
    });
  },

  async generateRgp(swapId) {
    const token = `RGP-MOCK-${swapId.slice(-4).toUpperCase()}`;
    return clone({
      gatePass: {
        token,
        swapId,
        status: "ACTIVE",
        issuedAt: nowIso(),
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
  },

  async suggestEquivalent(swapId) {
    const suggestion = {
      id: `seq_sug_${newId()}`,
      swapId,
      primarySku: "UNMARKED-GERMAN-SHAFT-ROLLER-XYZ99",
      equivalentSku: "SKF-6205-2RS",
      primaryBrand: "UNMARKED",
      equivalentBrand: "SKF",
      category: "BEARING",
      specs: { boreMm: 25, type: "Deep Groove Ball Bearing" },
      compatibilityScore: 0.9,
      notes: "Verified drop-in replacement from a completed MIDC swap.",
      status: "PENDING" as const,
      createdAt: nowIso(),
    };
    mockEquivalentSuggestions.unshift(suggestion);
    return clone({ suggestion });
  },

  async listEquivalentSuggestions() {
    return clone({ suggestions: mockEquivalentSuggestions });
  },

  async approveEquivalentSuggestion(id) {
    const suggestion = mockEquivalentSuggestions.find((item) => item.id === id);
    if (!suggestion) throw new RelayApiError(`Unknown suggestion: ${id}`, 404, "NOT_FOUND");
    suggestion.status = "APPROVED";
    return clone({
      suggestion,
      equivalent: {
        id: `eq_${newId()}`,
        primarySku: suggestion.primarySku,
        equivalentSku: suggestion.equivalentSku,
        primaryBrand: suggestion.primaryBrand,
        equivalentBrand: suggestion.equivalentBrand,
        category: suggestion.category,
        specs: suggestion.specs,
        compatibilityScore: suggestion.compatibilityScore,
        notes: suggestion.notes,
      },
    });
  },

  async ingestInventory(input) {
    const items = EXTRACTED_STOCK.map((item, index) => ({
      id: `ghost-${index}-${newId()}`,
      unitId: input.unitId,
      sellerName: mockUnits.find((unit) => unit.id === input.unitId)?.name ?? input.unitId,
      sku: item.sku,
      partName: item.name,
      brand: "UNMARKED",
      category: "OTHER" as const,
      quantity: item.quantity,
      confidenceScore: item.confidence,
      sourceType: input.sourceType,
      unitPriceInr: 0,
      imageUrls: [],
      rawSnippet: item.source,
      details: item.source,
      createdAt: nowIso(),
    }));
    return clone({
      unitId: input.unitId,
      sourceType: input.sourceType,
      extractedCount: items.length,
      vectorizedCount: items.length,
      items,
    });
  },

  async ensureOrg(input) {
    const base = mockUnits[0];
    return clone({
      org: {
        ...base,
        name: input.orgName?.trim() || base.name,
        zone: input.zone ?? base.zone,
        type: input.type ?? base.type,
      },
      created: true,
    });
  },

  async getMyOrg() {
    return clone({ org: mockUnits[0] });
  },

  async updateOrg(orgId, input) {
    const target = mockUnits.find((u) => u.id === orgId) ?? mockUnits[0];
    if (input.name !== undefined) target.name = input.name.trim() || target.name;
    if (input.zone !== undefined) target.zone = input.zone;
    if (input.type !== undefined) target.type = input.type;
    if (input.gstin !== undefined) target.gstin = input.gstin;
    if (input.phone !== undefined) target.phone = input.phone.trim() || undefined;
    return clone({ org: target });
  },

  async listInventory(params = {}) {
    const items = mockMarketplaceItems.filter((item) => {
      if (params.unitId && item.unitId !== params.unitId) return false;
      if (params.excludeUnitId && item.unitId === params.excludeUnitId) return false;
      if (params.category && item.category !== params.category) return false;
      return true;
    });
    return clone({ count: items.length, items });
  },

  async createInventory(input) {
    const imageUrls = (input.images ?? []).map((image) => image.base64);
    const item = {
      id: `mkt-${newId()}`,
      unitId: input.unitId,
      sellerName: mockUnits.find((unit) => unit.id === input.unitId)?.name ?? input.unitId,
      sku: input.sku,
      partName: input.partName,
      brand: input.brand,
      category: input.category,
      quantity: input.quantity ?? 1,
      unitPriceInr: input.unitPriceInr,
      imageUrls,
      rawSnippet: JSON.stringify(imageUrls),
      validFrom: input.validFrom,
      validUntil: input.validUntil,
      details: input.details,
      createdAt: nowIso(),
    };
    mockMarketplaceItems.unshift(item);
    return clone({ item, imageUrls, vectorizedCount: imageUrls.length > 0 ? 1 : 0 });
  },

  async updateInventory(itemId, input) {
    const target = mockMarketplaceItems.find((item) => item.id === itemId);
    if (!target) throw new RelayApiError(`Unknown listing: ${itemId}`, 404, "NOT_FOUND");
    if (input.sku !== undefined) target.sku = input.sku;
    if (input.partName !== undefined) target.partName = input.partName;
    if (input.brand !== undefined) target.brand = input.brand;
    if (input.category !== undefined) target.category = input.category;
    if (input.quantity !== undefined) target.quantity = input.quantity;
    if (input.unitPriceInr !== undefined) target.unitPriceInr = input.unitPriceInr;
    if (input.validFrom !== undefined) target.validFrom = input.validFrom;
    if (input.validUntil !== undefined) target.validUntil = input.validUntil;
    if (input.details !== undefined) target.details = input.details;
    if (input.existingImageUrls !== undefined || (input.images && input.images.length > 0)) {
      const kept =
        input.existingImageUrls !== undefined
          ? input.existingImageUrls
          : target.imageUrls.filter((u) => !(input.removedImageUrls ?? []).includes(u));
      const added = (input.images ?? []).map((img) => img.base64);
      target.imageUrls = [...kept, ...added].slice(0, 5);
    }
    return clone({ item: target });
  },

  async deleteInventory(itemId) {
    const index = mockMarketplaceItems.findIndex((item) => item.id === itemId);
    if (index >= 0) {
      mockMarketplaceItems.splice(index, 1);
      return { deleted: true };
    }
    return { deleted: false };
  },

  async orderPart(input) {
    const escrowBreakdown = computeEscrowBreakdown(input.partMrpInr, "BORROW_REPLACE");
    const swap: MarketplaceSwap = {
      id: `swp_${newId()}`,
      buyerUnitId: input.buyerUnitId,
      sellerUnitId: input.sellerUnitId,
      sku: input.sku,
      status: "CONFIRMED",
      partMrpInr: escrowBreakdown.partMrpInr,
      bountyInr: escrowBreakdown.bountyInr,
      escrowInr: escrowBreakdown.totalInr,
      tier: input.tier ?? 1,
      createdAt: nowIso(),
      paymentStatus: "PENDING",
      razorpayOrderId: null,
      razorpayPaymentId: null,
      escrowBreakdown,
    };
    mockSwapStore.set(swap.id, swap);
    return clone({ swap });
  },

  async listBillings(params = {}) {
    let transactions = getAllMockBillings();
    if (params.status) {
      transactions = transactions.filter((txn) => txn.paymentStatus === params.status);
    }
    return clone({
      transactions,
      summary: buildBillingSummary(transactions),
    });
  },

  async getBilling(id) {
    const match = getAllMockBillings().find(
      (txn) => txn.id === id || txn.invoiceNumber === id || txn.swapId === id,
    );
    if (!match) {
      throw new RelayApiError(`Billing record not found: ${id}`, 404, "NOT_FOUND");
    }
    return clone({ transaction: match });
  },

  async verifyRgpReturn(token, input) {
    const { token: pass } = await mockClient.getRgp(token);
    return clone({
      verified: true,
      confidence: 0.96,
      matchedSku: true,
      quantityMatched: true,
      conditionOk: true,
      discrepancies: [],
      reasoning:
        input.notes || `Sealed ${pass.authorizedItems[0]?.sku ?? "part"} box matches RGP quantity.`,
      gatePass: pass,
      swap: {
        id: "SWAP-4471",
        status: input.autoCompleteSwap === false ? "CONFIRMED" : "COMPLETED",
      },
    });
  },

  async resetDemo() {
    if (typeof window !== "undefined") window.location.reload();
    return { ok: true, resetAt: nowIso(), message: "Mock state reloaded" };
  },

  subscribe: (handler) => subscribeBroadcastChannel(handler, "mock"),
  publish: publishBroadcastChannel,
};

function withQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

const realClient: RelayClient = {
  isMock: false,
  apiOrigin: API_ORIGIN,

  getHealth: () => request<HealthResponse>("/health", undefined, { root: true, timeoutMs: 8_000 }),

  async getCrises() {
    const res = await request<CrisisListResponse>("/crises");
    const units = Array.isArray(res.units)
      ? res.units.map((raw) => {
          const record = raw as Unit & { lat?: unknown; lng?: unknown };
          const hasLocation =
            record.location &&
            typeof record.location.lat === "number" &&
            typeof record.location.lng === "number";
          if (hasLocation) return record;
          const lat = typeof record.lat === "number" ? record.lat : Number(record.lat);
          const lng = typeof record.lng === "number" ? record.lng : Number(record.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
            return { ...record, location: { lat, lng } };
          }
          return record;
        })
      : [];
    return { ...res, units };
  },

  async getStorekeeper(unitId) {
    return request<StorekeeperResponse>(
      `/storekeeper/${encodeURIComponent(unitId)}`,
    );
  },

  // Legacy phase-1 simulator endpoint not exposed on production backend; broadcast locally.
  async ingestEvent(input) {
    const eventId = `local-${newId()}`;
    const at = input.observedAt ?? nowIso();
    if (input.type === "PING") {
      publishBroadcastChannel(
        makeEvent(
          "unit.ping",
          {
            ping: {
              id: eventId,
              unitId: input.unitId,
              at,
              source: "AGENT",
              note: typeof input.payload.note === "string" ? input.payload.note : undefined,
            },
            unit: {
              id: input.unitId,
              name: input.unitId,
              status: "ONLINE",
              lastPingAt: at,
            },
          },
          "mock",
        ),
      );
    }
    return { accepted: true, eventId, receivedAt: at };
  },

  // Backend exposes GET /api/rgp/verify/:token instead of GET /api/rgp/:token.
  async getRgp(token) {
    try {
      const verify = await realClient.verifyRgp(token);
      if (verify.verified && verify.gatePass) {
        const gp = verify.gatePass;
        return {
          token: {
            token: gp.token ?? token,
            unitId: gp.lenderUnitId ?? gp.unitId ?? "unit",
            crisisId: gp.crisisId,
            recipientName: gp.recipientName ?? gp.borrowerUnitId ?? "Authorized Receiver",
            authorizedItems: gp.authorizedItems ?? [
              {
                sku: gp.sku ?? "—",
                name: gp.partName ?? gp.sku ?? "Authorized spare",
                quantity: gp.quantity ?? 1,
                unit: "pcs",
              },
            ],
            issuedAt: gp.issuedAt ?? nowIso(),
            expiresAt: gp.expiresAt ?? new Date(Date.now() + 86_400_000).toISOString(),
            status: gp.status ?? "ACTIVE",
          },
          unit: gp.lenderUnitId
            ? {
                id: gp.lenderUnitId,
                name: gp.lenderUnitId,
                status: "ONLINE",
                lastPingAt: null,
              }
            : null,
          isFallback: false,
        };
      }
    } catch {
      // Fall through to demo preview only for the well-known demo token.
    }
    const demo = mockRgpTokens.find((item) => item.token === token);
    if (demo) {
      return {
        token: clone(demo),
        unit: mockUnits.find((item) => item.id === demo.unitId) ?? null,
        isFallback: true,
      };
    }
    throw new RelayApiError(`RGP token not found: ${token}`, 404, "NOT_FOUND");
  },

  async verifyRgp(token) {
    try {
      return await request<RgpVerifyResponse>(`/rgp/verify/${encodeURIComponent(token)}`);
    } catch (error) {
      if (error instanceof RelayApiError && error.status === 404) {
        return { verified: false, message: error.message || "Invalid or unknown RGP token" };
      }
      throw error;
    }
  },

  getImmunity: (zone) =>
    request<ImmunityResponse>(`/immunity${withQuery({ zone })}`),

  getClusterImmunity: (zone = "HINGNA_MIDC") =>
    request<ClusterImmunityResponse>(`/cluster/immunity${withQuery({ zone })}`),

  getClusterRecommendations: (zone = "HINGNA_MIDC") =>
    request<ClusterRecommendationsResponse>(`/cluster/recommendations${withQuery({ zone })}`),

  createClusterPool: (input) =>
    request<{ pool: ClusterImmunityResponse["pools"][number] }>("/cluster/pools", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  searchCrisis: (input) =>
    request<CrisisSearchResponse>(
      "/crisis/search",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { timeoutMs: input.imageBase64 ? AI_TIMEOUT_MS : DEFAULT_TIMEOUT_MS },
    ),

  getPingCandidates: (crisisId, unitIds) =>
    request<PingCandidatesResponse>(
      `/crisis/${encodeURIComponent(crisisId)}/ping-candidates${withQuery({ unitIds: unitIds?.join(",") })}`,
    ),

  broadcastPing: (crisisId, input) =>
    request<BroadcastPingResponse>(`/crisis/${encodeURIComponent(crisisId)}/ping`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  respondToPing: (pingId, input) =>
    request<PingRespondResponse>(`/pings/${encodeURIComponent(pingId)}/respond`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  uploadShelfPhoto: (input) =>
    request<UploadShelfPhotoResponse>(
      "/uploads/shelf-photo",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { timeoutMs: AI_TIMEOUT_MS },
    ),

  createSwap: (input) =>
    request<SwapResponse>("/swaps", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  transitionSwap: (swapId, input) =>
    request<SwapResponse>(`/swaps/${encodeURIComponent(swapId)}/transition`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  inspectArrival: (swapId, input) =>
    request<InspectArrivalResponse>(
      `/swaps/${encodeURIComponent(swapId)}/inspect-arrival`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { timeoutMs: AI_TIMEOUT_MS },
    ),

  rejectUnsafeSwap: (swapId, input) =>
    request<RejectUnsafeResponse>(`/swaps/${encodeURIComponent(swapId)}/reject-unsafe`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  confirmDelivery: (swapId, input) =>
    request<ConfirmDeliveryResponse>(`/swaps/${encodeURIComponent(swapId)}/confirm-delivery`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  resolveBurnIn: (swapId, input) =>
    request<ResolveBurnInResponse>(`/swaps/${encodeURIComponent(swapId)}/burn-in/resolve`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  createPaymentOrder: (swapId) =>
    request<CreatePaymentOrderResponse>(
      `/swaps/${encodeURIComponent(swapId)}/payment/order`,
      {
        method: "POST",
        body: "{}",
      },
    ),

  verifyPayment: (swapId, input) =>
    request<VerifyPaymentResponse>(
      `/swaps/${encodeURIComponent(swapId)}/payment/verify`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),

  generateRgp: (swapId) =>
    request<GenerateRgpResponse>(`/swaps/${encodeURIComponent(swapId)}/rgp`, {
      method: "POST",
      body: "{}",
    }),

  suggestEquivalent: (swapId) =>
    request<SuggestEquivalentResponse>(
      `/swaps/${encodeURIComponent(swapId)}/suggest-equivalent`,
      { method: "POST", body: "{}" },
      { timeoutMs: AI_TIMEOUT_MS },
    ),

  listEquivalentSuggestions: () =>
    request<EquivalentSuggestionsResponse>("/equivalents/suggestions"),

  approveEquivalentSuggestion: (id) =>
    request<ApproveEquivalentResponse>(
      `/equivalents/suggestions/${encodeURIComponent(id)}/approve`,
      { method: "POST", body: "{}" },
    ),

  async ingestInventory(input) {
    const res = await request<InventoryIngestResponse>(
      "/inventory/ingest",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { timeoutMs: AI_TIMEOUT_MS },
    );
    return {
      ...res,
      items: Array.isArray(res.items) ? res.items.map(normalizeInventoryItem) : [],
    };
  },

  async ensureOrg(input) {
    const res = await request<unknown>("/orgs/ensure", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return normalizeOrgResponse(res);
  },

  async getMyOrg() {
    const res = await request<unknown>("/orgs/me");
    const normalized = normalizeOrgResponse(res);
    return { org: normalized.org };
  },

  async updateOrg(orgId, input) {
    const res = await request<unknown>(`/orgs/${encodeURIComponent(orgId)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    const normalized = normalizeOrgResponse(res);
    return { org: normalized.org };
  },

  async listInventory(params = {}) {
    const res = await request<{ count?: number; items?: Partial<MarketplaceItem>[] }>(
      `/inventory${withQuery({
        unitId: params.unitId,
        category: params.category,
        excludeUnitId: params.excludeUnitId,
      })}`,
    );
    const items = Array.isArray(res.items) ? res.items.map(normalizeInventoryItem) : [];
    return { count: res.count ?? items.length, items };
  },

  async createInventory(input) {
    const res = await request<{
      item: Partial<MarketplaceItem>;
      imageUrls?: string[];
      vectorizedCount?: number;
    }>(
      "/inventory",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { timeoutMs: AI_TIMEOUT_MS },
    );
    const normalized = normalizeInventoryItem(res.item ?? {});
    return {
      item: normalized,
      imageUrls: res.imageUrls ?? normalized.imageUrls,
      vectorizedCount: res.vectorizedCount ?? 0,
    };
  },

  async updateInventory(itemId, input) {
    const res = await request<{ item: Partial<MarketplaceItem> }>(
      `/inventory/${encodeURIComponent(itemId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
      { timeoutMs: input.images?.length ? AI_TIMEOUT_MS : DEFAULT_TIMEOUT_MS },
    );
    return { item: normalizeInventoryItem(res.item ?? { id: itemId }) };
  },

  async deleteInventory(itemId) {
    const res = await request<{ deleted?: boolean; ok?: boolean }>(
      `/inventory/${encodeURIComponent(itemId)}`,
      { method: "DELETE" },
    );
    return { deleted: Boolean(res?.deleted ?? res?.ok ?? true) };
  },

  orderPart: (input) =>
    request<OrderPartResponse>("/orders", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listBillings: (params = {}) =>
    request<BillingListResponse>(
      `/billings${withQuery({
        unitId: params.unitId,
        status: params.status,
      })}`,
    ),

  getBilling: (id) =>
    request<BillingDetailResponse>(`/billings/${encodeURIComponent(id)}`),

  verifyRgpReturn: (token, input) =>
    request<VerifyRgpReturnResponse>(
      `/rgp/verify-return/${encodeURIComponent(token)}`,
      { method: "POST", body: JSON.stringify(input) },
      { timeoutMs: AI_TIMEOUT_MS },
    ),

  resetDemo: (secret) =>
    request<{ ok: boolean; resetAt?: string; message?: string }>("/demo/reset", {
      method: "POST",
      headers: secret ? { "x-demo-reset-secret": secret } : undefined,
      body: JSON.stringify(secret ? { secret } : {}),
    }),

  subscribe(handler) {
    if (typeof window === "undefined") {
      return { unsubscribe: () => {}, getStatus: () => "offline" as const };
    }
    // Live backend currently has no /ws or /socket.io endpoint; only connect WS if explicitly set.
    if (!WS_URL) {
      return subscribeBroadcastChannel(handler, "connected");
    }
    let socket: WebSocket | null = null;
    let retryTimer = 0;
    let status: ConnectionStatus = "connecting";
    let disposed = false;

    const listener = (message: MessageEvent<string>) => {
      try {
        const parsed: unknown = JSON.parse(message.data);
        if (isUptimeEvent(parsed)) handler(parsed);
      } catch {
        // Ignore malformed frames; contract versioning handles compatibility.
      }
    };

    const connect = () => {
      if (disposed) return;
      status = socket ? "reconnecting" : "connecting";
      socket = new WebSocket(WS_URL);
      socket.addEventListener("open", () => {
        status = "connected";
      });
      socket.addEventListener("message", listener);
      socket.addEventListener("close", () => {
        if (disposed) return;
        status = "reconnecting";
        retryTimer = window.setTimeout(connect, 2500);
      });
      socket.addEventListener("error", () => {
        status = "offline";
        socket?.close();
      });
    };
    connect();
    const bc = subscribeBroadcastChannel(handler, status);

    return {
      unsubscribe: () => {
        disposed = true;
        window.clearTimeout(retryTimer);
        socket?.removeEventListener("message", listener);
        socket?.close();
        bc.unsubscribe();
      },
      getStatus: () => status,
    };
  },

  publish: publishBroadcastChannel,
};

export const apiClient: RelayClient = USE_MOCK ? mockClient : realClient;
