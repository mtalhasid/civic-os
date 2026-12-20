
"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { HeatLayer } from "leaflet.heat";
import "leaflet/dist/leaflet.css";

type MapReport = {
  id: string;
  title: string;
  category: string;
  status: string;
  severity: string | null;
  areaName: string | null;
  wardName: string | null;
  latitude: number;
  longitude: number;
};

type MapHotspot = {
  id: string;
  latitude: number;
  longitude: number;
  totalReports: number;
  activeReports: number;
  criticalReports: number;
  dominantCategory: string;
  areas: string[];
};

type Props = {
  reports: MapReport[];
  hotspots: MapHotspot[];
  selectedHotspot: string | null;
  onSelectHotspot: (id: string | null) => void;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });
}

export default function CivicHotspotMap({
  reports,
  hotspots,
  selectedHotspot,
  onSelectHotspot,
}: Props) {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const heatRef = useRef<L.Layer | null>(null);

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return;

    const map = L.map(mapElement.current, {
      center: [17.385, 78.4867],
      zoom: 12,
      zoomControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    mapRef.current = map;
    layersRef.current = L.layerGroup().addTo(map);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });

    resizeObserver.observe(mapElement.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
      heatRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;

    if (!map || !layers) return;

    layers.clearLayers();

    if (heatRef.current) {
      map.removeLayer(heatRef.current);
      heatRef.current = null;
    }

    const heatPoints = reports.map(
      (report) =>
        [
          report.latitude,
          report.longitude,
          report.severity === "CRITICAL"
            ? 1
            : report.severity === "HIGH"
              ? 0.8
              : 0.5,
        ] as [number, number, number]
    );

    if (heatPoints.length > 0) {
      const heatLayer = new HeatLayer(heatPoints, {
        radius: 28,
        blur: 22,
        maxZoom: 16,
        minOpacity: 0.3,
        max: 1,
      }) as unknown as L.Layer;

      heatLayer.addTo(map);
      heatRef.current = heatLayer;
    }

    hotspots.forEach((hotspot) => {
      const selected = hotspot.id === selectedHotspot;
      const radius = Math.min(14 + hotspot.totalReports * 2, 36);

      const circle = L.circleMarker(
        [hotspot.latitude, hotspot.longitude],
        {
          radius: selected ? radius + 5 : radius,
          color: selected ? "#166534" : "#ffffff",
          weight: selected ? 4 : 2,
          fillColor: hotspot.criticalReports > 0 ? "#ef4444" : "#16a34a",
          fillOpacity: 0.85,
        }
      );

      circle.bindPopup(`
        <div class="civic-hotspot-popup" style="min-width:170px;font-family:Arial,sans-serif">
          <strong class="civic-hotspot-popup-title" style="font-size:14px">
            ${escapeHtml(hotspot.areas[0] || "Civic hotspot")}
          </strong>
          <p class="civic-hotspot-popup-muted" style="margin:7px 0 3px;font-size:12px">
            ${hotspot.totalReports} nearby reports
          </p>
          <p class="civic-hotspot-popup-muted" style="margin:3px 0;font-size:12px">
            ${hotspot.activeReports} active issues
          </p>
          <p class="civic-hotspot-popup-muted" style="margin:3px 0;font-size:12px">
            ${hotspot.criticalReports} critical reports
          </p>
          <p style="margin:6px 0 0;color:#16a34a;font-size:11px;font-weight:600">
            ${escapeHtml(hotspot.dominantCategory.replaceAll("_", " "))}
          </p>
        </div>
      `);

      circle.on("click", () => {
        onSelectHotspot(hotspot.id);
      });

      circle.addTo(layers);
    });

    if (reports.length > 0) {
      const bounds = L.latLngBounds(
        reports.map((report) => [report.latitude, report.longitude])
      );

      map.fitBounds(bounds, {
        padding: [35, 35],
        maxZoom: 14,
      });
    }
  }, [reports, hotspots, selectedHotspot, onSelectHotspot]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#111c31]">
      <div className="absolute left-3 top-3 z-[500] rounded-xl border border-gray-100 bg-white/95 px-3 py-2 shadow-sm backdrop-blur dark:border-slate-600 dark:bg-[#111c31]/95">
        <p className="text-xs font-bold text-gray-900 dark:text-white">
          Civic density map
        </p>
        <p className="mt-0.5 text-[10px] text-gray-700 dark:text-slate-300">
          Complaint concentration and severity
        </p>
      </div>

      <div
        ref={mapElement}
        className="h-[360px] w-full sm:h-[450px] lg:h-[540px]"
      />

      <div className="flex flex-wrap items-center gap-4 border-t border-gray-100 bg-white px-4 py-3 dark:border-slate-700 dark:bg-[#111c31]">
        <div className="flex items-center gap-2 text-xs text-gray-900 dark:text-white">
          <span className="h-3 w-3 rounded-full bg-red-500" />
          Critical hotspot
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
          <span className="h-3 w-3 rounded-full bg-green-500" />
          Other hotspot
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
          <span className="h-3 w-3 rounded-full bg-orange-400 opacity-70" />
          Complaint density
        </div>
      </div>

      <style jsx global>{`
        .leaflet-container .leaflet-popup-content-wrapper,
        .leaflet-container .leaflet-popup-tip {
          background: #ffffff !important;
          color: #1e293b !important;
          border: 1px solid #e2e8f0;
        }

        .leaflet-container .leaflet-popup-content {
          color: #1e293b !important;
          margin: 12px 14px;
        }

        .leaflet-container .civic-hotspot-popup-title {
          color: #0f172a !important;
        }

        .leaflet-container .civic-hotspot-popup-muted {
          color: #475569 !important;
        }

        .leaflet-container .leaflet-popup-close-button {
          color: #64748b !important;
        }

        .dark .leaflet-container .leaflet-popup-content-wrapper,
        .dark .leaflet-container .leaflet-popup-tip {
          background: #111c31 !important;
          color: #f8fafc !important;
          border-color: #334155 !important;
        }

        .dark .leaflet-container .leaflet-popup-content,
        .dark .leaflet-container .civic-hotspot-popup-title {
          color: #f8fafc !important;
        }

        .dark .leaflet-container .civic-hotspot-popup-muted {
          color: #cbd5e1 !important;
        }

        .dark .leaflet-container .leaflet-popup-close-button {
          color: #cbd5e1 !important;
        }

        .dark .leaflet-container .leaflet-popup-close-button:hover {
          color: #ffffff !important;
        }

        .leaflet-container .leaflet-control-zoom {
          border: 1px solid #e2e8f0 !important;
          border-radius: 10px !important;
          overflow: hidden;
        }

        .leaflet-container .leaflet-control-zoom a {
          background: #ffffff !important;
          color: #1e293b !important;
          border-color: #e2e8f0 !important;
        }

        .dark .leaflet-container .leaflet-control-zoom {
          border-color: #334155 !important;
        }

        .dark .leaflet-container .leaflet-control-zoom a {
          background: #111c31 !important;
          color: #f8fafc !important;
          border-color: #334155 !important;
        }

        .dark .leaflet-container .leaflet-control-zoom a:hover {
          background: #1e293b !important;
          color: #ffffff !important;
        }
      `}</style>
    </div>
  );
}
