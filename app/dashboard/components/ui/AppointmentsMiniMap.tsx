// app/dashboard/components/AppointmentsMiniMap.tsx
"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";
import "leaflet-defaulticon-compatibility";

function makePinIcon(color: string, size: number = 28): L.DivIcon {
  const height = Math.round(size * 1.25);
  return L.divIcon({
    className: "",
    iconSize: [size, height],
    iconAnchor: [size / 2, height],
    popupAnchor: [0, -height + 4],
    html: `
      <svg width="${size}" height="${height}" viewBox="0 0 32 40"
        xmlns="http://www.w3.org/2000/svg"
        style="filter:drop-shadow(0 1px 3px rgba(0,0,0,0.35));">
        <path d="M16 1C7.7 1 1 7.7 1 16c0 9.5 15 23 15 23s15-13.5 15-23c0-8.3-6.7-15-15-15z"
          fill="${color}" stroke="#ffffff" stroke-width="2"/>
        <circle cx="16" cy="15" r="5" fill="#ffffff"/>
      </svg>`,
  });
}

const ICONS = {
  emerald: makePinIcon("#10b981"),
  blue: makePinIcon("#3b82f6"),
  amber: makePinIcon("#f59e0b"),
} as const;

const DEFAULT_CENTER = { lat: 6.5244, lng: 3.3792 };

function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    const c = map.getCenter();
    const delta = Math.abs(c.lat - center.lat) + Math.abs(c.lng - center.lng);
    if (delta > 0.0005) {
      map.flyTo([center.lat, center.lng], map.getZoom(), {
        duration: 0.5,
      });
    }
  }, [center, map]);
  return null;
}

function Resizer() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 200);
    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, [map]);
  return null;
}

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
  color?: "emerald" | "blue" | "amber";
}

export function AppointmentsMiniMap({
  points,
  height = 220,
}: {
  points: MapPoint[];
  height?: number;
}) {
  const center = useMemo(() => {
    if (points.length === 0) return DEFAULT_CENTER;
    const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
    const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
    return { lat, lng };
  }, [points]);

  if (points.length === 0) return null;

  return (
    <div
      style={{ height }}
      className="rounded-2xl overflow-hidden border border-emerald-100 bg-emerald-50 shadow-xs relative z-0"
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={12}
        scrollWheelZoom={false}
        dragging={true}
        style={{ height: "100%", width: "100%" }}
        preferCanvas
        className="z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={ICONS[p.color || "emerald"]}
          >
            <Popup>
              <div style={{ fontFamily: "inherit", minWidth: 140 }}>
                <div style={{ fontWeight: 700, fontSize: 12 }}>{p.label}</div>
                {p.sublabel && (
                  <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>
                    {p.sublabel}
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
        <Recenter center={center} />
        <Resizer />
      </MapContainer>
    </div>
  );
}
