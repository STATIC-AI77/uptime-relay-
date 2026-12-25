/**
 * UptimeRelay contract types
 * Shared domain types used by UI, mock fixtures, API client, and realtime payloads.
 */

export type UnitStatus = "ONLINE" | "DEGRADED" | "OFFLINE" | "UNKNOWN";

export type CrisisSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type CrisisStatus = "ACTIVE" | "CONTAINED" | "RESOLVED";

export type ClusterZone = "HINGNA_MIDC" | "BUTIBORI_MIDC" | "MIHAN";

export type InventorySourceType =
  | "HANDWRITTEN_REGISTER"
  | "TALLY_CSV"
  | "GST_INVOICE_PDF"
  | "MANUAL_SEED";

export type SwapLifecycleStatus =
  | "OPEN"
  | "PINGING"
  | "CONFIRMED"
  | "ESCROW_LOCKED"
  | "RGP_ISSUED"
  | "RESTOCK_ORDERED"
  | "COMPLETED"
  | "CANCELLED";

export type PingResponseStatus = "YES_IN_STOCK" | "UNAVAILABLE";

export type PartCondition = "NEW_WITH_PAPERS" | "USED_NO_PAPERS";

export type InspectionStatus =
  | "NOT_REQUIRED"
  | "PENDING_QUARANTINE"
  | "PASSED_BRIDGE"
  | "REJECTED_UNSAFE";

export type BurnInStatus =
  | "NONE"
  | "HOLD_24H_ACTIVE"
  | "RELEASED_SAFE"
  | "FAILED_VOIDED";

export interface InspectionChecklist {
  smoothSpin: boolean;
  dimensionsMatch: boolean;
  sealsIntact: boolean;
}

export interface DeratingAdvisory {
  maxLoadPercent: number;
  checkTempEveryHrs: number;
  mandatorySwapOutHrs: number;
  note: string;
}

export interface InspectionResult {
  verdict: "PASS_BRIDGE" | "CAUTION_DERATE" | "REJECT_UNSAFE";
  visualScore: number;
  findings: string[];
  checklist: InspectionChecklist;
  liabilitySignedBy: string;
  inspectedAt: string;
  provenanceCertId: string;
  deratingAdvisory: DeratingAdvisory;
}

export type EscrowPaymentStatus =
  | "PENDING"
  | "AUTHORIZED"
  | "CAPTURED"
  | "SIMULATED"
  | "VOIDED_REFUNDED";

export type EscrowSwapMode = "BORROW_REPLACE" | "DIRECT_BUY";

export interface EscrowBreakdown {
  partMrpInr: number;
  bountyInr: number;
  platformFeeInr: number;
  totalInr: number;
  swapMode: EscrowSwapMode;
}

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
  type?: string;
  zone?: string;
  gstin?: string;
  phone?: string;
  trustScore?: number;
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
  status: "ACTIVE" | "REDEEMED" | "EXPIRED" | "REVOKED" | string;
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
  factory?: string;
  score?: number;
  fulfilled?: number;
  avgResponseMinutes?: number;
  // Real backend leaderboard shape
  unitId?: string;
  unitName?: string;
  type?: string;
  trustScore?: number;
  swapsCompleted?: number;
}

export interface HealthResponse {
  uptime: number;
  message: string;
  date: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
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
  isFallback?: boolean;
}

export interface StorekeeperResponse {
  unit: Unit;
  recentPings: Ping[];
  activeCrises: Crisis[];
  isFallback?: boolean;
}

export interface IngestResponse {
  accepted: boolean;
  eventId: string;
  receivedAt: string;
}

export interface RgpResponse {
  token: RgpToken;
  unit: Unit | null;
  isFallback?: boolean;
}

export interface RgpVerifyResponse {
  verified: boolean;
  message?: string;
  gatePass?: Partial<RgpToken> & {
    token?: string;
    swapId?: string;
    borrowerUnitId?: string;
    lenderUnitId?: string;
    sku?: string;
    partName?: string;
    quantity?: number;
    borrowerGstin?: string;
    lenderGstin?: string;
    issuedAt?: string;
    expiresAt?: string;
    status?: string;
  };
  swap?: {
    id: string;
    status: string;
    sku?: string;
    partMrpInr?: number;
    bountyInr?: number;
    escrowInr?: number;
    borrowerUnitId?: string;
    lenderUnitId?: string;
    partCondition?: PartCondition;
    provenanceNote?: string | null;
    machineRiskExposureInr?: number;
    inspectionStatus?: InspectionStatus;
    inspectionResult?: InspectionResult | null;
    burnInStatus?: BurnInStatus;
    burnInEndsAt?: string | null;
    paymentStatus?: EscrowPaymentStatus;
    razorpayPaymentId?: string | null;
  };
  paymentStatus?: EscrowPaymentStatus;
  razorpayPaymentId?: string | null;
  escrowBreakdown?: EscrowBreakdown;
  [key: string]: unknown;
}

export interface ImmunityResponse {
  records: ImmunityRecord[];
  generatedAt: string;
  isFallback?: boolean;
}

/** Matches live backend Zod enum for inventory & cluster pools */
export type MarketplaceCategory =
  | "BEARING"
  | "V_BELT"
  | "PROXIMITY_SENSOR"
  | "SOLENOID_VALVE"
  | "VFD_DRIVE"
  | "HYDRAULIC_VALVE"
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
  hourlyDowntimeCostInr: number;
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
  requestingUnitName?: string;
  partName?: string;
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

export interface PingRespondRequest {
  unitId: string;
  status: PingResponseStatus;
  quantity?: number;
  verificationPhotoUrl?: string;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
}

export interface PingRespondResponse {
  ping: BroadcastPingRecord;
  swap?: MarketplaceSwap | null;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
  inspectionStatus?: InspectionStatus;
  inspectionResult?: InspectionResult | null;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
  [key: string]: unknown;
}

export interface UploadShelfPhotoRequest {
  pingId: string;
  imageBase64: string;
  mimeType?: string;
}

export interface UploadShelfPhotoResponse {
  photoUrl: string;
  pingId?: string;
  [key: string]: unknown;
}

export interface CreateSwapRequest {
  crisisId: string;
  pingId: string;
  borrowerUnitId: string;
  lenderUnitId: string;
  sku: string;
  tier: 1 | 2 | 3;
  partMrpInr: number;
  bountyInr?: number;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
}

export interface InspectArrivalRequest {
  imageBase64?: string;
  checklist: InspectionChecklist;
  machineRiskExposureInr: number;
  liabilitySignedBy: string;
}

export interface InspectArrivalResponse {
  swap: MarketplaceSwap;
  inspectionResult: InspectionResult;
  otpUnlocked: boolean;
}

export interface RejectUnsafeRequest {
  reason: string;
  autoPingBackup: true;
}

export interface RejectUnsafeResponse {
  swap: MarketplaceSwap;
  paymentStatus: "VOIDED_REFUNDED";
  trustPenaltyApplied: number;
  backupPingTriggered: boolean;
  backupUnit?: {
    id: string;
    name: string;
    etaMinutes: number;
  };
}

export interface ConfirmDeliveryRequest {
  otp: string;
}

export interface ConfirmDeliveryResponse {
  swap: MarketplaceSwap;
  paymentStatus?: EscrowPaymentStatus;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
  verified?: boolean;
  message?: string;
}

export interface ResolveBurnInRequest {
  outcome: "SAFE_RELEASE" | "EARLY_FAILURE";
  note: string;
}

export interface ResolveBurnInResponse {
  swap: MarketplaceSwap;
  paymentStatus: EscrowPaymentStatus;
  burnInStatus: BurnInStatus;
}

export interface TransitionSwapRequest {
  nextStatus: SwapLifecycleStatus;
}

export interface SwapResponse {
  swap: MarketplaceSwap;
  [key: string]: unknown;
}

export interface CreatePaymentOrderResponse {
  mode: "RAZORPAY" | "SIMULATED";
  orderId: string | null;
  amountPaise: number;
  currency: "INR";
  keyId: string | null;
  escrowBreakdown: EscrowBreakdown;
}

export type VerifyPaymentRequest =
  | {
      razorpay_payment_id: string;
      razorpay_signature: string;
    }
  | {
      simulate: true;
    };

export interface VerifyPaymentResponse {
  swap: MarketplaceSwap;
  rgp: GenerateRgpResponse["gatePass"];
  paymentStatus: EscrowPaymentStatus;
  escrowBreakdown: EscrowBreakdown;
}

export interface GenerateRgpResponse {
  gatePass: Partial<RgpToken> & {
    token: string;
    swapId?: string;
    qrPayload?: string;
    status?: string;
    issuedAt?: string;
    expiresAt?: string;
  };
  swap?: MarketplaceSwap;
  [key: string]: unknown;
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
  zone: ClusterZone;
  sku: string;
  partName: string;
  category: MarketplaceCategory | string;
  affectedUnitsCount: number;
  breakdownsLast90Days: number;
  unitCostInr: number;
  perUnitContributionInr: number;
  anchorDealerUnitId: string;
  anchorDealerName: string;
  estimatedDispatchMinutes?: number;
}

export interface InventoryIngestRequest {
  unitId: string;
  sourceType: InventorySourceType;
  fileName?: string;
  contentBase64?: string;
  rawText?: string;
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
  email?: string;
  orgName?: string;
  zone?: ClusterZone;
  type?: string;
}

export interface OrgUpdateRequest {
  name?: string;
  zone?: ClusterZone;
  type?: string;
  gstin?: string;
  phone?: string;
}

export interface OrgEnsureResponse {
  org: Unit;
  created: boolean;
}

export interface OrgResponse {
  org: Unit;
}

export interface CreateInventoryInput {
  unitId: string;
  sku: string;
  partName: string;
  brand: string;
  category: MarketplaceCategory;
  quantity?: number;
  unitPriceInr: number;
  images?: MarketplaceImageInput[];
  validFrom?: string;
  validUntil?: string;
  details?: string;
}

export interface UpdateInventoryInput {
  sku?: string;
  partName?: string;
  brand?: string;
  category?: MarketplaceCategory;
  quantity?: number;
  unitPriceInr?: number;
  images?: MarketplaceImageInput[];
  existingImageUrls?: string[];
  removedImageUrls?: string[];
  validFrom?: string;
  validUntil?: string;
  details?: string;
}

export interface MarketplaceItem {
  id: string;
  unitId: string;
  sellerName?: string;
  sku: string;
  normalizedSku?: string;
  partName: string;
  brand: string;
  category: MarketplaceCategory | string;
  quantity?: number;
  estimatedQtyMin?: number;
  estimatedQtyMax?: number;
  confidenceScore?: number;
  lastPurchasedAt?: string;
  sourceType?: string;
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
  tier?: number;
}

export interface MarketplaceSwap {
  id: string;
  crisisId?: string;
  pingId?: string;
  buyerUnitId?: string;
  sellerUnitId?: string;
  borrowerUnitId?: string;
  lenderUnitId?: string;
  sku: string;
  status: SwapLifecycleStatus | string;
  partMrpInr: number;
  bountyInr: number;
  escrowInr: number;
  tier: number;
  createdAt: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  paymentStatus?: EscrowPaymentStatus;
  escrowBreakdown?: EscrowBreakdown;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  machineRiskExposureInr?: number;
  inspectionStatus?: InspectionStatus;
  inspectionResult?: InspectionResult | null;
  burnInStatus?: BurnInStatus;
  burnInEndsAt?: string | null;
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

export type BillingDirection = "BOUGHT" | "SOLD" | "BORROWED" | "LENT";

export interface BillingParty {
  unitId: string;
  name: string;
  gstin?: string | null;
  zone?: string | null;
}

export interface BillingTransaction {
  id: string;
  invoiceNumber: string;
  swapId: string;
  rgpToken?: string | null;
  sku: string;
  partName: string;
  quantity: number;
  direction: BillingDirection;
  swapStatus: SwapLifecycleStatus | string;
  paymentStatus: EscrowPaymentStatus;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  escrowBreakdown: EscrowBreakdown;
  buyer: BillingParty;
  seller: BillingParty;
  createdAt: string;
  authorizedAt?: string | null;
  capturedAt?: string | null;
  settledAt?: string | null;
}

export interface BillingSummary {
  totalCount: number;
  pendingCount: number;
  authorizedCount: number;
  capturedCount: number;
  simulatedCount: number;
  totalSpentInr: number;
  escrowHeldInr: number;
  pendingAmountInr: number;
  settledAmountInr: number;
}

export interface BillingListResponse {
  transactions: BillingTransaction[];
  summary: BillingSummary;
}

export interface BillingDetailResponse {
  transaction: BillingTransaction;
}
