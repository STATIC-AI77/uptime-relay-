/**
 * UptimeRelay contract types (Phase 1)
 * Shared domain types used by UI, mock fixtures, and realtime payloads.
 */

export type UnitStatus = "ONLINE" | "DEGRADED" | "OFFLINE" | "UNKNOWN";

export type CrisisSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type CrisisStatus = "ACTIVE" | "CONTAINED" | "RESOLVED";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Unit {
  id: string;
  name: string;
  status: UnitStatus;
  lastPingAt: string | null; // ISO timestamp
  location?: GeoPoint;
  storekeeperName?: string;
  supplies?: SupplyItem[];
}

export interface SupplyItem {
  sku: string;
  name: string;
  quantity: number;
  unit: string;
  updatedAt: string; // ISO timestamp
}

export interface Crisis {
  id: string;
  title: string;
  severity: CrisisSeverity;
  status: CrisisStatus;
  affectedUnitIds: string[];
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  summary?: string;
}

export interface Ping {
  id: string;
  unitId: string;
  at: string; // ISO timestamp
  latencyMs?: number;
  source: "AGENT" | "STOREKEEPER" | "SYSTEM";
  note?: string;
}

export interface IngestEventInput {
  unitId: string;
  type: "PING" | "STATUS_REPORT" | "SUPPLY_UPDATE";
  payload: Record<string, unknown>;
  observedAt?: string; // ISO timestamp
}

export interface RgpToken {
  token: string;
  unitId: string;
  crisisId?: string;
  recipientName: string;
  authorizedItems: Array<{
    sku: string;
    name: string;
    quantity: number;
    unit: string;
  }>;
  issuedAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  redeemedAt?: string | null;
  status: "ACTIVE" | "REDEEMED" | "EXPIRED" | "REVOKED";
}

export interface ImmunityRecord {
  unitId: string;
  unitName: string;
  immunityScore: number; // 0-100
  tier: "NONE" | "BRONZE" | "SILVER" | "GOLD";
  lastEvaluatedAt: string; // ISO timestamp
  reasons: string[];
}

export interface TrustScore {
  factory: string;
  score: number;
  fulfilled: number;
  avgResponseMinutes: number;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: ApiError;
}

/** REST resource shapes */
export interface CrisisListResponse {
  crises: Crisis[];
  units: Unit[];
  generatedAt: string;
}

export interface StorekeeperResponse {
  unit: Unit;
  recentPings: Ping[];
  activeCrises: Crisis[];
}

export interface IngestResponse {
  accepted: boolean;
  eventId: string;
  receivedAt: string;
}

export interface RgpResponse {
  token: RgpToken;
  unit: Unit | null;
}

export interface ImmunityResponse {
  records: ImmunityRecord[];
  generatedAt: string;
}

export type MarketplaceCategory =
  | "BEARING"
  | "VFD"
  | "PLC"
  | "SEAL"
  | "MOTOR"
  | "ELECTRICAL"
  | "OTHER";

export interface AiExtraction {
  extractedSku: string;
  partName: string;
  brand: string;
  category: string;
  specs: Record<string, string | number>;
  confidence: number;
}

export interface CrisisSearchUnit {
  id: string;
  name: string;
  type: string;
  zone: string;
  lat: number;
  lng: number;
  trustScore: number;
}

export interface CrisisOption {
  tier: 1 | 2 | 3;
  unit: CrisisSearchUnit;
  matchedSku: string;
  partName: string;
  brand: string;
  distanceKm: number;
  etaMinutes: number;
  partCostInr: number;
  bountyInr: number;
  totalCrisisCostInr: number;
  oemWaitCostInr: number;
  savingsInr: number;
  confidenceScore: number;
  equivalenceNote: string | null;
}

export interface CrisisSearchRequest {
  requestingUnitId: string;
  querySku?: string;
  imageBase64?: string;
  partDescription?: string;
  category?: string;
  hourlyDowntimeCostInr?: number;
  oemLeadTimeHours?: number;
}

export interface CrisisSearchResponse {
  crisis: {
    id: string;
    requestingUnitId: string;
    requestedSku: string;
    partDescription: string;
    category: string;
    hourlyDowntimeCostInr: number;
    oemLeadTimeHours: number;
    status: string;
    createdAt: string;
    resolvedAt: string | null;
  };
  aiExtraction: AiExtraction | null;
  options: CrisisOption[];
  summary: {
    exactMatches: number;
    equivalentMatches: number;
    fabricationMatches: number;
    bestSavingsInr: number;
  };
}

export interface PingCandidate {
  unitId: string;
  unitName: string;
  acceptanceScore: number;
  estimatedResponseMinutes: number;
  trustScore: number;
  reason: string;
}

export interface PingCandidatesResponse {
  crisisId: string;
  rankedTargets: PingCandidate[];
}

export interface BroadcastPingRequest {
  targetUnitIds: string[];
  sku: string;
  tier: 1 | 2 | 3;
  bountyInr: number;
  requestingUnitName: string;
  partName: string;
}

export interface BroadcastPingRecord {
  id: string;
  crisisId: string;
  targetUnitId: string;
  sku: string;
  tier: number;
  bountyInr: number;
  status: string;
  verificationPhotoUrl: string | null;
  respondedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface BroadcastPingResponse {
  crisisId: string;
  pings: BroadcastPingRecord[];
  rankedTargets: PingCandidate[];
  expiresInSeconds: number;
}

export interface EquivalentSuggestion {
  id: string;
  swapId: string;
  primarySku: string;
  equivalentSku: string;
  primaryBrand: string;
  equivalentBrand: string;
  category: string;
  specs: Record<string, string | number>;
  compatibilityScore: number;
  notes: string;
  status: "PENDING" | "APPROVED";
  createdAt: string;
}

export interface SuggestEquivalentResponse {
  suggestion: EquivalentSuggestion;
}

export interface EquivalentSuggestionsResponse {
  suggestions: EquivalentSuggestion[];
}

export interface EquivalentRule {
  id: string;
  primarySku: string;
  equivalentSku: string;
  primaryBrand: string;
  equivalentBrand: string;
  category: string;
  specs: Record<string, string | number>;
  compatibilityScore: number;
  notes: string;
}

export interface ApproveEquivalentResponse {
  suggestion: EquivalentSuggestion;
  equivalent: EquivalentRule;
}

export interface ClusterPoolRecommendation {
  zone: string;
  sku: string;
  partName: string;
  category: string;
  recommendedQty: number;
  affectedUnitsCount: number;
  predictedBreakdownsNext90Days: number;
  estimatedUnitCostInr: number;
  perUnitContributionInr: number;
  anchorDealerUnitId: string;
  anchorDealerName: string;
  rationale: string;
}

export interface ClusterPool {
  id: string;
  zone: string;
  sku: string;
  partName: string;
  category: string;
  affectedUnitsCount: number;
  breakdownsLast90Days: number;
  unitCostInr: number;
  perUnitContributionInr: number;
  anchorDealerUnitId: string;
  anchorDealerName: string;
  estimatedDispatchMinutes: number;
  isActive: boolean;
}

export interface ClusterImmunityResponse {
  zone: string;
  pools: ClusterPool[];
  recommendations: ClusterPoolRecommendation[];
  leaderboard: TrustScore[];
  records?: ImmunityRecord[];
}

export interface ClusterRecommendationsResponse {
  zone: string;
  recommendations: ClusterPoolRecommendation[];
}

export interface CreateClusterPoolInput {
  zone: string;
  sku: string;
  partName: string;
  category: string;
  affectedUnitsCount: number;
  breakdownsLast90Days: number;
  unitCostInr: number;
  perUnitContributionInr: number;
  anchorDealerUnitId: string;
  anchorDealerName: string;
  estimatedDispatchMinutes: number;
}

export interface InventoryIngestRequest {
  unitId: string;
  sourceType: string;
  fileName?: string;
  contentBase64?: string;
}

export interface InventoryIngestResponse {
  unitId: string;
  sourceType: string;
  extractedCount: number;
  vectorizedCount: number;
  items: MarketplaceItem[];
}

export interface MarketplaceImageInput {
  base64: string;
  mimeType: string;
}

export interface OrgEnsureRequest {
  userId: string;
  email: string;
  orgName?: string;
}

export interface OrgEnsureResponse {
  org: Unit;
  created: boolean;
}

export interface CreateInventoryInput {
  unitId: string;
  sku: string;
  partName: string;
  brand: string;
  category: MarketplaceCategory;
  quantity: number;
  unitPriceInr: number;
  images: MarketplaceImageInput[];
  validFrom?: string;
  validUntil?: string;
  details?: string;
}

export interface MarketplaceItem {
  id: string;
  unitId: string;
  sellerName: string;
  sku: string;
  partName: string;
  brand: string;
  category: MarketplaceCategory;
  quantity: number;
  unitPriceInr: number;
  imageUrls: string[];
  rawSnippet?: string;
  validFrom?: string;
  validUntil?: string;
  details?: string;
  createdAt: string;
}

export interface InventoryListResponse {
  count: number;
  items: MarketplaceItem[];
}

export interface CreateInventoryResponse {
  item: MarketplaceItem;
  imageUrls: string[];
  vectorizedCount: number;
}

export interface OrderPartRequest {
  buyerUnitId: string;
  sellerUnitId: string;
  sku: string;
  partMrpInr: number;
  tier: number;
}

export interface MarketplaceSwap {
  id: string;
  buyerUnitId: string;
  sellerUnitId: string;
  sku: string;
  status: string;
  partMrpInr: number;
  bountyInr: number;
  escrowInr: number;
  tier: number;
  createdAt: string;
}

export interface OrderPartResponse {
  swap: MarketplaceSwap;
}

export interface VerifyRgpReturnRequest {
  imageBase64: string;
  notes?: string;
  autoCompleteSwap?: boolean;
}

export interface VerifyRgpReturnResponse {
  verified: boolean;
  confidence: number;
  matchedSku: boolean;
  quantityMatched: boolean;
  conditionOk: boolean;
  discrepancies: string[];
  reasoning: string;
  gatePass: RgpToken;
  swap: {
    id: string;
    status: string;
  };
}
