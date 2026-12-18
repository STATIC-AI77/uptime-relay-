import {
  isUptimeEvent,
  type EventHandler,
  type UptimeEvent,
} from "../../contract/events";
import type {
  CrisisListResponse,
  ImmunityResponse,
  IngestEventInput,
  IngestResponse,
  RgpResponse,
  StorekeeperResponse,
} from "../../contract/types";
import {
  mockCrises,
  mockImmunityRecords,
  mockPings,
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

export interface RelayClient {
  isMock: boolean;
  getCrises(): Promise<CrisisListResponse>;
  getStorekeeper(unitId: string): Promise<StorekeeperResponse>;
  ingestEvent(input: IngestEventInput): Promise<IngestResponse>;
  getRgp(token: string): Promise<RgpResponse>;
  getImmunity(): Promise<ImmunityResponse>;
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
