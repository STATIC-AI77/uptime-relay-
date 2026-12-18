"use client";

import { useEffect, useRef, useState } from "react";
import type L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface RadarUnit {
  id: string;
  name: string;
  status: string;
  location: { lat: number; lng: number };
  distanceKm: number;
}

export function RadarMap({
  units,
  factory,
  radarActive,
}: {
  units: RadarUnit[];
  factory: { name: string; location: { lat: number; lng: number } };
  radarActive: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let disposed = false;
    void import("leaflet").then((leaflet) => {
      if (disposed || !hostRef.current || mapRef.current) return;
      const map = leaflet.map(hostRef.current, {
        center: [factory.location.lat, factory.location.lng],
        zoom: 10,
        zoomControl: false,
        attributionControl: false,
      });
      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
        })
        .addTo(map);
      markersRef.current = leaflet.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
      window.setTimeout(() => map.invalidateSize(), 0);
    });
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, [factory.location.lat, factory.location.lng]);

  useEffect(() => {
    if (!ready || !markersRef.current) return;
    let leaflet: typeof L;
    void import("leaflet").then((module) => {
      leaflet = module;
      const group = markersRef.current;
      if (!group) return;
      group.clearLayers();

      leaflet
        .circle(factory.location, {
          radius: radarActive ? 9500 : 4500,
          color: radarActive ? "#ffb000" : "#31383f",
          weight: 1,
          fillColor: radarActive ? "#ffb000" : "#31383f",
          fillOpacity: 0.08,
          className: radarActive ? "radar-pulse" : "",
        })
        .addTo(group);

      leaflet
        .marker(factory.location, {
          icon: leaflet.divIcon({
            className: "factory-marker",
            html: "<span>FA</span>",
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          }),
        })
        .bindPopup(`<b>${factory.name}</b>`)
        .addTo(group);

      units.forEach((unit) => {
        const color =
          unit.status === "ONLINE" ? "#42e565" : unit.status === "OFFLINE" ? "#ff3b30" : "#ffb000";
        leaflet
          .marker(unit.location, {
            icon: leaflet.divIcon({
              className: "unit-marker",
              html: `<span style="border-color:${color};box-shadow:0 0 12px ${color}">${unit.name.charAt(0)}</span>`,
              iconSize: [28, 28],
              iconAnchor: [14, 14],
            }),
          })
          .bindPopup(`<b>${unit.name}</b><br/>${unit.distanceKm.toFixed(1)} km · ${unit.status}`)
          .addTo(group);
      });
    });
  }, [factory, ready, radarActive, units]);

  return (
    <div className="relative h-[360px] w-full overflow-hidden border border-edge bg-[#0d1114]">
      <div ref={hostRef} className="absolute inset-0" />
      {!ready ? (
        <div className="absolute inset-0 grid place-items-center text-xs text-white/40">
          Initializing MIDC radar map...
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-2 left-2 z-400 bg-black/75 px-2 py-1 text-[9px] uppercase tracking-[0.12em] text-white/50">
        Hingna / Butibori MIDC · OpenStreetMap
      </div>
    </div>
  );
}
