"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type L from "leaflet";
import "leaflet/dist/leaflet.css";
import { estimateEtaMinutes } from "@/lib/demo-data";

export interface RadarUnit {
  id: string;
  name: string;
  status: string;
  location: { lat: number; lng: number };
  distanceKm: number;
  etaMinutes?: number;
  tier?: 1 | 2 | 3;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function RadarMap({
  units,
  factory,
  radarActive,
  selectedUnitId,
  pingedUnitIds = [],
  confirmedUnitId,
  onSelectUnit,
}: {
  units: RadarUnit[];
  factory: { name: string; location: { lat: number; lng: number } };
  radarActive: boolean;
  selectedUnitId?: string;
  pingedUnitIds?: string[];
  confirmedUnitId?: string;
  onSelectUnit?: (unitId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const onSelectUnitRef = useRef(onSelectUnit);
  const lastFitSignatureRef = useRef<string>("");
  const [ready, setReady] = useState(false);
  const [tilesOffline, setTilesOffline] = useState(false);
  const [scrollZoomEnabled, setScrollZoomEnabled] = useState(false);

  useEffect(() => {
    onSelectUnitRef.current = onSelectUnit;
  }, [onSelectUnit]);

  useEffect(() => {
    let disposed = false;
    void import("leaflet").then((leaflet) => {
      if (disposed || !hostRef.current || mapRef.current) return;
      leafletRef.current = leaflet;

      const map = leaflet.map(hostRef.current, {
        center: [factory.location.lat, factory.location.lng],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: false,
        attributionControl: false,
      });
      map.zoomControl?.setPosition("bottomright");

      const enableScrollZoom = () => {
        map.scrollWheelZoom.enable();
        if (!disposed) setScrollZoomEnabled(true);
      };
      const disableScrollZoom = () => {
        map.scrollWheelZoom.disable();
        if (!disposed) setScrollZoomEnabled(false);
      };
      map.on("click", enableScrollZoom);
      map.on("focus", enableScrollZoom);
      map.on("blur", disableScrollZoom);

      const tiles = leaflet.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          errorTileUrl:
            "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        },
      );

      let failedCount = 0;
      tiles.on("tileerror", (event) => {
        failedCount += 1;
        const img = event.tile;
        if (img) {
          img.classList.add("radar-tile-hidden");
        }
        if (!disposed && failedCount >= 2) {
          setTilesOffline(true);
        }
      });
      tiles.on("tileload", () => {
        if (!disposed) {
          setTilesOffline(false);
        }
      });

      tiles.addTo(map);
      layersRef.current = leaflet.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
      window.setTimeout(() => map.invalidateSize(), 0);
    });

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layersRef.current = null;
      leafletRef.current = null;
      lastFitSignatureRef.current = "";
    };
  }, [factory.location.lat, factory.location.lng]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const container = containerRef.current;
      const map = mapRef.current;
      if (!container || !map) return;
      if (container.contains(event.target as Node)) {
        map.scrollWheelZoom.enable();
        setScrollZoomEnabled(true);
      } else {
        map.scrollWheelZoom.disable();
        setScrollZoomEnabled(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && mapRef.current) {
        mapRef.current.scrollWheelZoom.disable();
        setScrollZoomEnabled(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const primaryUnitId = confirmedUnitId ?? selectedUnitId;
  const pingKey = useMemo(
    () => [...pingedUnitIds].sort().join(","),
    [pingedUnitIds],
  );
  const unitsSignature = useMemo(
    () =>
      units
        .map(
          (unit) =>
            `${unit.id}:${unit.location.lat.toFixed(4)},${unit.location.lng.toFixed(4)}`,
        )
        .join("|"),
    [units],
  );

  useEffect(() => {
    const map = mapRef.current;
    const group = layersRef.current;
    const leaflet = leafletRef.current;
    if (!ready || !map || !group || !leaflet) return;

    group.clearLayers();

    // Pulsing / ambient radar ring centered on Factory A
    leaflet
      .circle(factory.location, {
        radius: radarActive ? 8500 : 4200,
        color: radarActive ? "#d97706" : "#789681",
        weight: radarActive ? 1.5 : 1,
        dashArray: radarActive ? "6 6" : undefined,
        fillColor: radarActive ? "#f59e0b" : "#789681",
        fillOpacity: radarActive ? 0.08 : 0.05,
        className: radarActive ? "radar-pulse" : "",
        interactive: false,
      })
      .addTo(group);

    // Inner range ring for visual tactical depth
    leaflet
      .circle(factory.location, {
        radius: 2500,
        color: "#789681",
        weight: 1,
        opacity: 0.35,
        fill: false,
        dashArray: "3 6",
        interactive: false,
      })
      .addTo(group);

    const pingSet = new Set(pingedUnitIds);

    // Draw dashed amber lines to active ping targets (excluding primary route line)
    if (radarActive || pingSet.size > 0) {
      units.forEach((unit) => {
        if (unit.id === primaryUnitId) return;
        const isPingTarget = pingSet.has(unit.id);
        if (!isPingTarget) return;
        leaflet
          .polyline([factory.location, unit.location], {
            color: "#d97706",
            weight: 2.25,
            opacity: 0.85,
            dashArray: "7 7",
            className: "radar-route-ping",
            interactive: false,
          })
          .addTo(group);
      });
    }

    // Draw bold emerald dashed route line + midpoint ETA pill to primary unit
    const primaryUnit = primaryUnitId
      ? units.find((unit) => unit.id === primaryUnitId)
      : undefined;

    if (primaryUnit) {
      const isConfirmed = primaryUnit.id === confirmedUnitId;
      leaflet
        .polyline([factory.location, primaryUnit.location], {
          color: isConfirmed ? "#059669" : "#2563eb",
          weight: isConfirmed ? 3.5 : 3,
          opacity: 0.95,
          dashArray: isConfirmed ? "10 6" : "8 6",
          className: isConfirmed
            ? "radar-route-confirmed"
            : "radar-route-selected",
          interactive: false,
        })
        .addTo(group);

      const midLat = (factory.location.lat + primaryUnit.location.lat) / 2;
      const midLng = (factory.location.lng + primaryUnit.location.lng) / 2;
      const eta =
        primaryUnit.etaMinutes ?? estimateEtaMinutes(primaryUnit.distanceKm);
      const badge = isConfirmed
        ? `<span class="radar-eta-status radar-eta-confirmed">CONFIRMED</span>`
        : primaryUnit.tier
          ? `<span class="radar-eta-status radar-eta-tier">T${primaryUnit.tier}</span>`
          : "";

      leaflet
        .marker([midLat, midLng], {
          interactive: false,
          zIndexOffset: 900,
          icon: leaflet.divIcon({
            className: "radar-eta-pill-wrapper",
            html: `<div class="radar-eta-pill${isConfirmed ? " is-confirmed" : ""}">${badge}<span>${eta} min · ${primaryUnit.distanceKm.toFixed(1)} km</span></div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
        })
        .addTo(group);
    }

    // Distinct Factory A hub pin + floating label
    leaflet
      .marker(factory.location, {
        zIndexOffset: 1000,
        icon: leaflet.divIcon({
          className: "factory-marker",
          html: `<div class="factory-hub"><span class="factory-hub-pin">FA</span><span class="factory-hub-label">Your Plant — Factory A</span></div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
      })
      .bindPopup(
        `<b>${escapeHtml(factory.name)}</b><br/>Requesting plant hub`,
      )
      .addTo(group);

    // Cluster unit markers
    units.forEach((unit) => {
      const isSelected = unit.id === selectedUnitId;
      const isConfirmed = unit.id === confirmedUnitId;
      const isPinged = pingSet.has(unit.id);
      const color = isConfirmed
        ? "#059669"
        : isSelected
          ? "#2563eb"
          : isPinged
            ? "#d97706"
            : unit.status === "ONLINE"
              ? "#2f7b5b"
              : unit.status === "OFFLINE"
                ? "#b4473f"
                : "#8b5cf6";

      const eta = unit.etaMinutes ?? estimateEtaMinutes(unit.distanceKm);
      const size = isConfirmed || isSelected ? 34 : 28;
      const classes = [
        "unit-pin",
        isConfirmed ? "is-confirmed" : "",
        isSelected ? "is-selected" : "",
        isPinged && !isConfirmed && !isSelected ? "is-pinged" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const marker = leaflet
        .marker(unit.location, {
          zIndexOffset: isConfirmed ? 850 : isSelected ? 800 : isPinged ? 700 : 500,
          icon: leaflet.divIcon({
            className: "unit-marker",
            html: `<span class="${classes}" style="border-color:${color};box-shadow:0 0 ${isSelected || isConfirmed ? "16px" : "10px"} ${color}55">${escapeHtml(unit.name.charAt(0))}</span>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
        })
        .bindPopup(
          `<b>${escapeHtml(unit.name)}</b><br/>${unit.distanceKm.toFixed(1)} km · ~${eta} min · ${escapeHtml(unit.status)}${isConfirmed ? "<br/><b>Confirmed lender</b>" : ""}`,
        );

      marker.on("click", () => {
        onSelectUnitRef.current?.(unit.id);
      });

      marker.addTo(group);
    });

    // Auto fitBounds when visible unit set or active route changes
    const fitSignature = `${unitsSignature}::${primaryUnitId ?? ""}::${pingKey}`;
    if (fitSignature !== lastFitSignatureRef.current) {
      lastFitSignatureRef.current = fitSignature;
      const points: [number, number][] = [
        [factory.location.lat, factory.location.lng],
      ];
      if (primaryUnit) {
        points.push([primaryUnit.location.lat, primaryUnit.location.lng]);
        // Keep other ping targets visible too if active
        units.forEach((unit) => {
          if (pingSet.has(unit.id) && unit.id !== primaryUnit.id) {
            points.push([unit.location.lat, unit.location.lng]);
          }
        });
      } else {
        units.forEach((unit) => {
          points.push([unit.location.lat, unit.location.lng]);
        });
      }
      if (points.length >= 2) {
        map.fitBounds(leaflet.latLngBounds(points), {
          padding: [48, 48],
          maxZoom: 14,
          animate: true,
        });
      } else {
        map.setView([factory.location.lat, factory.location.lng], 13, {
          animate: true,
        });
      }
    }
  }, [
    confirmedUnitId,
    factory,
    pingKey,
    pingedUnitIds,
    primaryUnitId,
    radarActive,
    ready,
    selectedUnitId,
    units,
    unitsSignature,
  ]);

  return (
    <div
      ref={containerRef}
      className={`radar-grid-backdrop relative isolate z-0 h-[280px] w-full overflow-hidden rounded-[18px] border shadow-[inset_0_1px_0_rgba(255,253,248,0.8)] transition sm:h-[380px] ${
        scrollZoomEnabled
          ? "border-accent ring-2 ring-accent/20"
          : "border-edge-strong"
      }`}
    >
      <div ref={hostRef} className="radar-leaflet-host absolute inset-0" />
      {!ready ? (
        <div className="absolute inset-0 grid place-items-center bg-paper/70 px-4 text-center text-xs font-medium tracking-[0.04em] text-muted">
          Initializing MIDC radar map...
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[450] flex max-w-[calc(100%-4.75rem)] items-center gap-2 truncate rounded-full border border-edge bg-paper-bright/92 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-soft shadow-sm backdrop-blur-sm sm:max-w-[calc(100%-5.5rem)] sm:px-3 sm:tracking-[0.14em]">
        <span className="truncate">
          {tilesOffline
            ? "Nagpur MIDC · Offline Tactical Grid"
            : "Nagpur MIDC · OpenStreetMap"}
        </span>
      </div>
      {ready ? (
        <div className="pointer-events-none absolute right-3 top-3 z-[450] rounded-full border border-edge bg-paper-bright/92 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-soft shadow-sm backdrop-blur-sm sm:tracking-[0.1em]">
          {scrollZoomEnabled ? (
            "Scroll zoom active"
          ) : (
            <>
              <span className="sm:hidden">Tap map to zoom</span>
              <span className="hidden sm:inline">Click map to zoom</span>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
