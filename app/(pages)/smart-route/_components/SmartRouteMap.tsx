
"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Maximize2, X, MapPin, AlertTriangle, Layers3 } from "lucide-react";

interface FlaggedComplaint {
  id: string;
  title: string;
  category: string;
  status: string;
  areaName: string;
  lat: number;
  lng: number;
  distanceFromRoute: number;
}

interface Report {
  id: string;
  title: string;
  category: string;
  status: string;
  areaName: string;
  latitude: number | null;
  longitude: number | null;
}

interface Props {
  routePoints: [number, number][];
  sourceCoords: { lat: number; lng: number } | null;
  destCoords: { lat: number; lng: number } | null;
  sourceName: string;
  destName: string;
  flaggedComplaints: FlaggedComplaint[];
  allReports?: Report[];
}

function categoryColor(category: string) {
  const cat = category.toUpperCase();

  if (cat.includes("ROAD") || cat.includes("POTHOLE")) return "#ef4444";
  if (cat.includes("GARBAGE") || cat.includes("DUMPING")) return "#ea580c";
  if (cat.includes("WATER") || cat.includes("FLOOD")) return "#3b82f6";
  if (cat.includes("LIGHT") || cat.includes("TRAFFIC")) return "#eab308";
  if (cat.includes("ANIMAL") || cat.includes("DOG")) return "#8b5cf6";

  return "#10b981";
}

function getCategoryLabel(category: string) {
  const cat = category.toUpperCase();

  if (cat.includes("ROAD") || cat.includes("POTHOLE")) return "Roads";
  if (cat.includes("GARBAGE") || cat.includes("DUMPING")) return "Garbage";
  if (cat.includes("WATER") || cat.includes("FLOOD")) return "Water";
  if (cat.includes("LIGHT") || cat.includes("TRAFFIC")) return "Traffic / Light";
  if (cat.includes("DRAIN")) return "Drainage";
  if (cat.includes("ANIMAL")) return "Stray Animals";
  if (cat.includes("ENCROACH")) return "Encroachment";

  return "City Issue";
}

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

const legendCategories = [
  "ROAD",
  "GARBAGE",
  "WATER",
  "LIGHT",
  "ANIMAL",
  "OTHER",
];

export default function SmartRouteMap({
  routePoints,
  sourceCoords,
  destCoords,
  sourceName,
  destName,
  flaggedComplaints,
  allReports = [],
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const [map, setMap] = useState<L.Map | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const toggleFullScreen = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen().catch(console.error);
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(console.error);
    }
  };

  useEffect(() => {
    if (!map) return;

    const firstResize = window.setTimeout(() => map.invalidateSize(), 150);
    const secondResize = window.setTimeout(() => map.invalidateSize(), 350);

    return () => {
      window.clearTimeout(firstResize);
      window.clearTimeout(secondResize);
    };
  }, [isFullScreen, map]);

  useEffect(() => {
    if (!mapRef.current || map) return;

    let instance: L.Map | null = null;

    const initTimeout = window.setTimeout(() => {
      if (!mapRef.current) return;

      instance = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(instance);

      instance.setView([17.385, 78.4867], 12);
      instance.invalidateSize();

      setMap(instance);
    }, 100);

    return () => {
      window.clearTimeout(initTimeout);
      instance?.remove();
      setMap(null);
    };
  }, []);

  useEffect(() => {
    if (!map) return;

    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) return;
      map.removeLayer(layer);
    });

    const flaggedIds = new Set(flaggedComplaints.map((complaint) => complaint.id));

    allReports.forEach((report) => {
      const lat = report.latitude ?? (report as any).lat;
      const lng = report.longitude ?? (report as any).lng;

      if (
        typeof lat !== "number" ||
        typeof lng !== "number" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        flaggedIds.has(report.id)
      ) {
        return;
      }

      const color = categoryColor(report.category);

      const coloredIcon = L.divIcon({
        className: "",
        html: `
          <div style="
            width:14px;
            height:14px;
            background:${color};
            border:2px solid white;
            border-radius:50%;
            box-shadow:0 2px 6px rgba(0,0,0,0.3);
            display:block;
            cursor:pointer;
          "></div>
        `,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });

      L.marker([lat, lng], {
        icon: coloredIcon,
        zIndexOffset: 0,
      })
        .addTo(map)
        .bindPopup(`
          <div style="min-width:150px;padding:3px;">
            <p style="
              margin:0;
              font-size:10px;
              font-weight:700;
              color:${color};
              text-transform:uppercase;
              letter-spacing:0.05em;
            ">
              ${escapeHtml(getCategoryLabel(report.category))}
            </p>
            <p style="
              margin:5px 0 0;
              font-size:13px;
              font-weight:700;
              color:#1f2937;
            ">
              ${escapeHtml(report.title)}
            </p>
            <p style="margin:3px 0 0;font-size:11px;color:#64748b;">
              ${escapeHtml(report.areaName)}
            </p>
          </div>
        `);
    });

    let polyline: L.Polyline | null = null;

    if (routePoints.length > 0) {
      L.polyline(routePoints, {
        color: "#16a34a",
        weight: 12,
        opacity: 0.12,
      }).addTo(map);

      polyline = L.polyline(routePoints, {
        color: "#16a34a",
        weight: 5,
        opacity: 0.95,
        lineJoin: "round",
      }).addTo(map);
    }

    if (sourceCoords && destCoords) {
      const createEndpointIcon = (label: string, color: string) =>
        L.divIcon({
          className: "custom-div-icon",
          html: `
            <div style="
              width:30px;
              height:30px;
              background:${color};
              border:3px solid white;
              border-radius:50%;
              box-shadow:0 2px 8px rgba(0,0,0,0.3);
              display:flex;
              align-items:center;
              justify-content:center;
              color:white;
              font-size:13px;
              font-weight:800;
            ">
              ${label}
            </div>
          `,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

      L.marker([sourceCoords.lat, sourceCoords.lng], {
        icon: createEndpointIcon("A", "#16a34a"),
      })
        .addTo(map)
        .bindPopup(`<strong>Start:</strong> ${escapeHtml(sourceName)}`);

      L.marker([destCoords.lat, destCoords.lng], {
        icon: createEndpointIcon("B", "#111827"),
      })
        .addTo(map)
        .bindPopup(`<strong>Destination:</strong> ${escapeHtml(destName)}`);
    }

    flaggedComplaints.forEach((complaint) => {
      const warningIcon = L.divIcon({
        className: "custom-div-icon",
        html: `
          <div style="
            width:26px;
            height:26px;
            background:#f59e0b;
            border:2px solid white;
            border-radius:50%;
            box-shadow:0 2px 6px rgba(0,0,0,0.3);
            display:flex;
            align-items:center;
            justify-content:center;
            color:white;
            font-size:14px;
            font-weight:800;
          ">!</div>
        `,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      L.marker([complaint.lat, complaint.lng], {
        icon: warningIcon,
        zIndexOffset: 1000,
      })
        .addTo(map)
        .bindPopup(`
          <div style="min-width:180px;padding:3px;">
            <strong style="color:#111827;font-size:13px;">
              ${escapeHtml(complaint.title)}
            </strong>
            <p style="margin:5px 0 0;color:#64748b;font-size:11px;">
              ${escapeHtml(complaint.category.replace(/_/g, " "))}
            </p>
            <p style="margin:3px 0;color:#64748b;font-size:11px;">
              ${escapeHtml(complaint.areaName)}
            </p>
            <p style="margin:5px 0;color:#d97706;font-size:11px;font-weight:700;">
              ${complaint.distanceFromRoute}m from route
            </p>
            <a
              href="/reports/${encodeURIComponent(complaint.id)}"
              style="color:#059669;font-size:11px;font-weight:700;text-decoration:none;"
            >
              View report →
            </a>
          </div>
        `);
    });

    if (polyline) {
      map.fitBounds(polyline.getBounds(), {
        padding: [45, 45],
      });
    } else if (allReports.length > 0 && !sourceCoords) {
      map.setView([17.385, 78.4867], 12);
    }

    const resizeTimeout = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => window.clearTimeout(resizeTimeout);
  }, [
    map,
    routePoints,
    sourceCoords,
    destCoords,
    sourceName,
    destName,
    flaggedComplaints,
    allReports,
  ]);

  return (
    <div
      ref={containerRef}
      className={`
        relative isolate w-full overflow-hidden
        border border-[var(--border)]
        bg-[var(--surface)]
        shadow-[var(--shadow-md)]
        transition-all duration-300
        ${
          isFullScreen
            ? "h-screen rounded-none"
            : "h-full min-h-[500px] rounded-2xl"
        }
      `}
    >
      {/* Map */}
      <div
        ref={mapRef}
        className="relative z-0 h-full min-h-[500px] w-full"
      />

     
      {/* Top map information */}
      <div className="pointer-events-none absolute left-4 top-4 z-[400] flex items-center gap-2 sm:left-5 sm:top-5">
        <div className="flex items-center gap-2 rounded-xl border border-white/70 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-xl dark:border-neutral-700 dark:bg-black/95">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <MapPin size={15} />
          </span>

          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-gray-400 dark:text-gray-400">
              Route map
            </p>
            <p className="text-xs font-bold text-gray-900 dark:text-white">
              Hyderabad, India
            </p>
          </div>
        </div>
      </div>

      {/* Fullscreen control */}
      <div className="absolute right-4 top-4 z-[500] sm:right-5 sm:top-5">
        <button
          type="button"
          onClick={toggleFullScreen}
          aria-label={isFullScreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="
            inline-flex items-center gap-2 rounded-xl
            border border-gray-200/80 bg-white/95
            px-3 py-2.5 text-xs font-bold text-gray-800
            shadow-lg backdrop-blur-xl
            transition-all duration-200
            hover:-translate-y-0.5 hover:bg-white hover:shadow-xl
            active:translate-y-0
            focus-visible:outline-none focus-visible:ring-2
            focus-visible:ring-emerald-500
            dark:border-neutral-700 dark:bg-black/95 dark:text-white
            dark:hover:bg-neutral-900
          "
        >
          {isFullScreen ? <X size={15} /> : <Maximize2 size={15} />}

          <span className="hidden sm:inline">
            {isFullScreen ? "Exit fullscreen" : "Fullscreen"}
          </span>
        </button>
      </div>

      {/* Issue legend */}
      <div
        className="
          absolute bottom-4 left-4 z-[500]
          w-[190px] max-w-[calc(100%-2rem)]
          rounded-2xl border border-white/70
          bg-white/95 p-3.5 shadow-xl
          backdrop-blur-xl
          sm:bottom-5 sm:left-5 sm:w-[205px] sm:p-4
          dark:border-neutral-700 dark:bg-black/95
        "
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-200">
              <Layers3 size={14} />
            </span>

            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-gray-800 dark:text-white">
                Map legend
              </p>
              <p className="text-[9px] text-gray-400 dark:text-gray-400">
                City issue categories
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {legendCategories.map((category) => (
            <div key={category} className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white dark:ring-neutral-900"
                style={{ backgroundColor: categoryColor(category) }}
              />

              <span className="text-[11px] font-medium text-gray-600 dark:text-gray-200">
                {getCategoryLabel(category)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 border-t border-gray-100 pt-3 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <span className="h-1 w-5 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-200">
              Selected route
            </span>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-white">
              !
            </span>
            <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-200">
              Nearby flagged issue
            </span>
          </div>
        </div>
      </div>

      {/* Flagged issue count */}
      {flaggedComplaints.length > 0 && (
        <div className="absolute bottom-4 right-4 z-[400] sm:bottom-5 sm:right-5">
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-xl dark:border-amber-800 dark:bg-black/95">
            <AlertTriangle size={14} className="text-amber-600" />
            <span className="text-xs font-bold text-gray-800 dark:text-white">
              {flaggedComplaints.length} nearby{" "}
              {flaggedComplaints.length === 1 ? "issue" : "issues"}
            </span>
          </div>
        </div>
      )}
            </div>
    );
}