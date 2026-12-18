import {
  isUptimeEvent,
  type EventHandler,
  type UptimeEvent,
} from "../../contract/events";
import type {
  ApproveEquivalentResponse,
  BroadcastPingRequest,
  BroadcastPingResponse,
  ClusterImmunityResponse,
  ClusterRecommendationsResponse,
  CreateClusterPoolInput,
  CreateInventoryInput,
  CreateInventoryResponse,
  CrisisListResponse,
  CrisisSearchRequest,
  CrisisSearchResponse,
  CrisisSearchUnit,
  EquivalentSuggestionsResponse,
  ImmunityResponse,
  IngestEventInput,
  IngestResponse,
  InventoryIngestRequest,
  InventoryIngestResponse,
  InventoryListResponse,
  MarketplaceSwap,
  OrgEnsureRequest,
  OrgEnsureResponse,
  OrderPartRequest,
  OrderPartResponse,
  PingCandidatesResponse,
  RgpResponse,
  StorekeeperResponse,
  SuggestEquivalentResponse,
  VerifyRgpReturnRequest,
  VerifyRgpReturnResponse,
} from "../../contract/types";
import {
  EXTRACTED_STOCK,
  RESCUE_RESULTS,
  TRUST_SCORES,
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

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";
const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws";
const CHANNEL_NAME = "uptime-relay:events";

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${response.statusText}`);
  }
  return (await response.json()) as T;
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

const SEARCH_UNITS: Record<string, CrisisSearchUnit> = {
  "unit-north-01": {
    id: "unit-north-01",
    name: "North Clinic Stores",
    type: "DEALER",
    zone: "HINGNA_MIDC",
    lat: 21.112,
    lng: 78.981,
    trustScore: 94,
  },
  "unit-south-02": {
    id: "unit-south-02",
    name: "Butibori Depot",
    type: "DEALER",
    zone: "BUTIBORI_MIDC",
    lat: 21.098,
    lng: 79.112,
    trustScore: 88,
  },
  "unit-east-03": {
    id: "unit-east-03",
    name: "Hingna Rewind Works",
    type: "FABRICATOR",
    zone: "HINGNA_MIDC",
    lat: 21.121,
    lng: 79.083,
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
  getCrises(): Promise<CrisisListResponse>;
  getStorekeeper(unitId: string): Promise<StorekeeperResponse>;
  ingestEvent(input: IngestEventInput): Promise<IngestResponse>;
  getRgp(token: string): Promise<RgpResponse>;
  getImmunity(): Promise<ImmunityResponse>;
  getClusterImmunity(zone?: string): Promise<ClusterImmunityResponse>;
  getClusterRecommendations(zone?: string): Promise<ClusterRecommendationsResponse>;
  createClusterPool(input: CreateClusterPoolInput): Promise<{ pool: ClusterImmunityResponse["pools"][number] }>;
  searchCrisis(input: CrisisSearchRequest): Promise<CrisisSearchResponse>;
  getPingCandidates(crisisId: string, unitIds?: string[]): Promise<PingCandidatesResponse>;
  broadcastPing(crisisId: string, input: BroadcastPingRequest): Promise<BroadcastPingResponse>;
  suggestEquivalent(swapId: string): Promise<SuggestEquivalentResponse>;
  listEquivalentSuggestions(): Promise<EquivalentSuggestionsResponse>;
  approveEquivalentSuggestion(id: string): Promise<ApproveEquivalentResponse>;
  ingestInventory(input: InventoryIngestRequest): Promise<InventoryIngestResponse>;
  ensureOrg(input: OrgEnsureRequest): Promise<OrgEnsureResponse>;
  listInventory(params?: InventoryListParams): Promise<InventoryListResponse>;
  createInventory(input: CreateInventoryInput): Promise<CreateInventoryResponse>;
  orderPart(input: OrderPartRequest): Promise<OrderPartResponse>;
  verifyRgpReturn(
    token: string,
    input: VerifyRgpReturnRequest,
  ): Promise<VerifyRgpReturnResponse>;
  resetDemo(): Promise<{ ok: boolean; resetAt: string }>;
  subscribe(handler: EventHandler): SubscribeHandle;
  publish(event: UptimeEvent): void;
}

const mockClient: RelayClient = {
  isMock: true,

  async getCrises() {
    return clone({
      crises: mockCrises,
      units: mockUnits,
      generatedAt: nowIso(),
    });
  },

  async getStorekeeper(unitId) {
    const unit = mockUnits.find((item) => item.id === unitId);
    if (!unit) throw new Error(`Unknown unit: ${unitId}`);
    return clone({
      unit,
      recentPings: mockPings[unitId] ?? [],
      activeCrises: mockCrises.filter(
        (crisis) =>
          crisis.status === "ACTIVE" && crisis.affectedUnitIds.includes(unitId),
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
    if (!match) throw new Error(`Unknown or invalid token: ${token}`);
    const unit = mockUnits.find((item) => item.id === match.unitId) ?? null;
    return clone({ token: match, unit });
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
      estimatedDispatchMinutes: input.estimatedDispatchMinutes,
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
      const partCostInr = chosen?.mrp ?? result.bounty * 3;
      const totalCrisisCostInr =
        partCostInr + result.bounty + (result.etaMinutes / 60) * hourlyCost;
      const oemWaitCostInr = hourlyCost * oemHours;
      return {
        tier: result.tier,
        unit,
        matchedSku: result.sku,
        partName: result.name,
        brand: result.tier === 1 ? "SKF" : result.tier === 2 ? "SKF Equivalent" : "Local",
        distanceKm: Number((result.etaMinutes * 0.14).toFixed(1)),
        etaMinutes: result.etaMinutes,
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
          trustScore / 100 * 0.74 + confirmations * 0.045 + onlineBoost,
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
              id: `ping-${newId()}`,
              unitId: unit.id,
              at: createdAt,
              source: "SYSTEM",
              note: `${input.partName} · ₹${input.bountyInr} bounty · rank #${rankedTargets.indexOf(target) + 1}`,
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
    if (!suggestion) throw new Error(`Unknown suggestion: ${id}`);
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
      unitPriceInr: 0,
      imageUrls: [],
      rawSnippet: JSON.stringify([input.fileName ?? "uploaded-artifact"]),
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
        name: input.orgName?.trim() || "Factory A — Hingna MIDC",
      },
      created: true,
    });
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
    const imageUrls = input.images.map((image) => image.base64);
    const item = {
      id: `mkt-${newId()}`,
      unitId: input.unitId,
      sellerName: mockUnits.find((unit) => unit.id === input.unitId)?.name ?? input.unitId,
      sku: input.sku,
      partName: input.partName,
      brand: input.brand,
      category: input.category,
      quantity: input.quantity,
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

  async orderPart(input) {
    const bountyInr = Math.round(input.partMrpInr * 0.15);
    const swap: MarketplaceSwap = {
      id: `swp_${newId()}`,
      buyerUnitId: input.buyerUnitId,
      sellerUnitId: input.sellerUnitId,
      sku: input.sku,
      status: "OPEN",
      partMrpInr: input.partMrpInr,
      bountyInr,
      escrowInr: input.partMrpInr + bountyInr,
      tier: input.tier,
      createdAt: nowIso(),
    };
    return clone({ swap });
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
      reasoning: input.notes || `Sealed ${pass.authorizedItems[0]?.sku ?? "part"} box matches RGP quantity.`,
      gatePass: pass,
      swap: {
        id: "SWAP-4471",
        status: input.autoCompleteSwap === false ? "CONFIRMED" : "COMPLETED",
      },
    });
  },

  async resetDemo() {
    window.location.reload();
    return { ok: true, resetAt: nowIso() };
  },

  subscribe(handler) {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
      return { unsubscribe: () => {}, getStatus: () => "mock" as const };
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
      getStatus: () => "mock" as const,
    };
  },

  publish(event) {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(event);
    channel.close();
  },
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

  getCrises: () => request<CrisisListResponse>("/crises"),
  getStorekeeper: (unitId) =>
    request<StorekeeperResponse>(`/storekeeper/${encodeURIComponent(unitId)}`),
  ingestEvent: (input) =>
    request<IngestResponse>("/ingest", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getRgp: (token) => request<RgpResponse>(`/rgp/${encodeURIComponent(token)}`),
  getImmunity: () => request<ImmunityResponse>("/immunity"),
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
    request<CrisisSearchResponse>("/crisis/search", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getPingCandidates: (crisisId, unitIds) =>
    request<PingCandidatesResponse>(
      `/crisis/${encodeURIComponent(crisisId)}/ping-candidates${withQuery({ unitIds: unitIds?.join(",") })}`,
    ),
  broadcastPing: (crisisId, input) =>
    request<BroadcastPingResponse>(`/crisis/${encodeURIComponent(crisisId)}/ping`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  suggestEquivalent: (swapId) =>
    request<SuggestEquivalentResponse>(
      `/swaps/${encodeURIComponent(swapId)}/suggest-equivalent`,
      { method: "POST", body: "{}" },
    ),
  listEquivalentSuggestions: () =>
    request<EquivalentSuggestionsResponse>("/equivalents/suggestions"),
  approveEquivalentSuggestion: (id) =>
    request<ApproveEquivalentResponse>(
      `/equivalents/suggestions/${encodeURIComponent(id)}/approve`,
      { method: "POST", body: "{}" },
    ),
  ingestInventory: (input) =>
    request<InventoryIngestResponse>("/inventory/ingest", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  ensureOrg: (input) =>
    request<OrgEnsureResponse>("/orgs/ensure", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  listInventory: (params = {}) =>
    request<InventoryListResponse>(
      `/inventory${withQuery({
        unitId: params.unitId,
        category: params.category,
        excludeUnitId: params.excludeUnitId,
      })}`,
    ),
  createInventory: (input) =>
    request<CreateInventoryResponse>("/inventory", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  orderPart: (input) =>
    request<OrderPartResponse>("/orders", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  verifyRgpReturn: (token, input) =>
    request<VerifyRgpReturnResponse>(
      `/rgp/verify-return/${encodeURIComponent(token)}`,
      { method: "POST", body: JSON.stringify(input) },
    ),
  resetDemo: () =>
    request<{ ok: boolean; resetAt: string }>("/demo/reset", { method: "POST" }),

  subscribe(handler) {
    if (typeof window === "undefined") {
      return { unsubscribe: () => {}, getStatus: () => "offline" as const };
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
        status = "reconnecting";
        retryTimer = window.setTimeout(connect, 1500);
      });
      socket.addEventListener("error", () => {
        status = "offline";
        socket?.close();
      });
    };
    connect();

    return {
      unsubscribe: () => {
        disposed = true;
        window.clearTimeout(retryTimer);
        socket?.removeEventListener("message", listener);
        socket?.close();
      },
      getStatus: () => status,
    };
  },

  publish(event) {
    void event;
  },
};

export const apiClient: RelayClient = USE_MOCK ? mockClient : realClient;
