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
