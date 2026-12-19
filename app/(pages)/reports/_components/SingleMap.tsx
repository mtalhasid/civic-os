
"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function getCategoryColor(category?: string) {
  if (!category) return "#22c55e";

  const cat = category.toUpperCase();

  if (cat.includes("ROAD") || cat.includes("POTHOLE")) return "#ef4444";
  if (cat.includes("GARBAGE") || cat.includes("DUMPING")) return "#ea580c";
  if (cat.includes("WATER") || cat.includes("FLOOD")) return "#3b82f6";
  if (cat.includes("LIGHT") || cat.includes("TRAFFIC")) return "#eab308";
  if (cat.includes("DOG") || cat.includes("ANIMAL")) return "#8b5cf6";

  return "#22c55e";
}

const createPinIcon = (category?: string) => {
  const bg = getCategoryColor(category);
  const size = 20;

  return L.divIcon({
    className: "custom-report-icon",
    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        background:${bg};
        border:3px solid white;
        border-radius:50%;
        box-shadow:0 3px 10px rgba(0,0,0,0.45);
      "></div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

function MapInvalidate() {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => window.clearTimeout(timer);
  }, [map]);

  return null;
}

export default function SingleMap({
  lat,
  lng,
  category,
}: {
  lat: number;
  lng: number;
  category?: string;
}) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    (lat === 0 && lng === 0)
  ) {
    return (
      <div className="h-full w-full flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-muted)]">
        Location not provided
      </div>
    );
  }

  return (
    <div className="single-report-map relative z-0 h-full w-full overflow-hidden rounded-xl border border-[var(--border)]">
      <MapContainer
        center={[lat, lng]}
        zoom={15}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom={false}
        zoomControl={true}
        attributionControl={false}
      >
        <MapInvalidate />

        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />

        <Marker
          position={[lat, lng]}
          icon={createPinIcon(category)}
        />
      </MapContainer>

      <style jsx global>{`
        .single-report-map .leaflet-control-zoom {
          border: 1px solid var(--border) !important;
          border-radius: 10px !important;
          overflow: hidden;
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.16) !important;
        }

        .single-report-map .leaflet-control-zoom a {
          background: var(--surface) !important;
          color: var(--text-heading) !important;
          border-bottom: 1px solid var(--border) !important;
          transition: background 0.2s ease;
        }

        .single-report-map .leaflet-control-zoom a:hover {
          background: var(--surface-hover) !important;
          color: var(--text-heading) !important;
        }

        .single-report-map .leaflet-control-zoom a:last-child {
          border-bottom: none !important;
        }

        .single-report-map .leaflet-control-zoom a.leaflet-disabled {
          color: var(--text-muted) !important;
          opacity: 0.55;
        }

        .single-report-map .leaflet-control-attribution {
          background: var(--surface) !important;
          color: var(--text-muted) !important;
        }

        .single-report-map .leaflet-control-attribution a {
          color: var(--text-heading) !important;
        }

        .single-report-map .leaflet-tile {
          outline: none;
        }
      `}</style>
    </div>
  );
}
