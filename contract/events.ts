/**
 * UptimeRelay realtime event contract (Phase 1)
 * These events flow over WSS in production and BroadcastChannel in mock mode.
 */

import type {
  BurnInStatus,
  Crisis,
  EscrowBreakdown,
  EscrowPaymentStatus,
  InspectionStatus,
  PartCondition,
  Ping,
  RgpToken,
  SupplyItem,
  Unit,
  UnitStatus,
} from "./types";

export const EVENT_VERSION = 1 as const;

export type EventType =
  | "unit.ping"
  | "unit.status_changed"
  | "crisis.updated"
  | "rgp.redeemed"
  | "inventory.updated"
  | "payment.updated";

export interface EventEnvelope<TType extends EventType, TPayload> {
  v: typeof EVENT_VERSION;
  id: string;
  type: TType;
  at: string; // ISO timestamp
  source: "mock" | "server";
  payload: TPayload;
}

export interface UnitPingPayload {
  ping: Ping;
  unit: Pick<Unit, "id" | "name" | "status" | "lastPingAt">;
}

export interface UnitStatusChangedPayload {
  unitId: string;
  previous: UnitStatus;
  next: UnitStatus;
  at: string; // ISO timestamp
  reason?: string;
}

export interface CrisisUpdatedPayload {
  crisis: Crisis;
}

export interface RgpRedeemedPayload {
  token: RgpToken;
  redeemedAt: string;
}

export interface InventoryUpdatedPayload {
  unitId: string;
  items: SupplyItem[];
  updatedAt: string;
  swapId?: string;
  partCondition?: PartCondition;
  provenanceNote?: string | null;
  inspectionStatus?: InspectionStatus;
}

export interface PaymentUpdatedPayload {
  swapId: string;
  rgpToken?: string;
  paymentStatus: EscrowPaymentStatus;
  razorpayPaymentId?: string | null;
  escrowBreakdown?: EscrowBreakdown;
  burnInStatus?: BurnInStatus;
  inspectionStatus?: InspectionStatus;
}

export type UnitPingEvent = EventEnvelope<"unit.ping", UnitPingPayload>;
export type UnitStatusChangedEvent = EventEnvelope<
  "unit.status_changed",
  UnitStatusChangedPayload
>;
export type CrisisUpdatedEvent = EventEnvelope<"crisis.updated", CrisisUpdatedPayload>;
export type RgpRedeemedEvent = EventEnvelope<"rgp.redeemed", RgpRedeemedPayload>;
export type InventoryUpdatedEvent = EventEnvelope<
  "inventory.updated",
  InventoryUpdatedPayload
>;
export type PaymentUpdatedEvent = EventEnvelope<"payment.updated", PaymentUpdatedPayload>;

export type UptimeEvent =
  | UnitPingEvent
  | UnitStatusChangedEvent
  | CrisisUpdatedEvent
  | RgpRedeemedEvent
  | InventoryUpdatedEvent
  | PaymentUpdatedEvent;

export type EventHandler = (event: UptimeEvent) => void;

export function isUptimeEvent(value: unknown): value is UptimeEvent {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.v === EVENT_VERSION &&
    typeof v.id === "string" &&
    typeof v.type === "string" &&
    typeof v.at === "string" &&
    (v.source === "mock" || v.source === "server") &&
    typeof v.payload === "object" &&
    v.payload !== null
  );
}
