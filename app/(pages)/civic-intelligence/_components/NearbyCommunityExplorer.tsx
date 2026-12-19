
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Crosshair,
  MapPin,
  LocateFixed,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

type UserLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

type NearbyPlace = {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  religion: string | null;
  openingHours: string | null;
  phone: string | null;
};

type ReverseGeocodeResult = {
  display_name?: string;
  address?: {
    neighbourhood?: string;
    suburb?: string;
    city_district?: string;
    town?: string;
    city?: string;
    village?: string;
    county?: string;
    state?: string;
    postcode?: string;
    road?: string;
  };
};

const CATEGORY_STYLES: Record<
  string,
  { symbol: string; color: string }
> = {
  TEMPLE: { symbol: "🛕", color: "#ea580c" },
  MOSQUE: { symbol: "🌙", color: "#059669" },
  CHURCH: { symbol: "⛪", color: "#2563eb" },
  PLACE_OF_WORSHIP: { symbol: "🛐", color: "#7c3aed" },
  PLAYGROUND: { symbol: "🛝", color: "#16a34a" },
  PARK: { symbol: "🌳", color: "#65a30d" },
  COMMUNITY_HALL: { symbol: "🏛️", color: "#9333ea" },
  PHARMACY: { symbol: "💊", color: "#dc2626" },
  GENERAL_STORE: { symbol: "🏪", color: "#d97706" },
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

function buildReadableAddress(result: ReverseGeocodeResult) {
  const address = result.address;

  if (!address) {
    return result.display_name ?? "Address unavailable";
  }

  const locality =
    address.neighbourhood ||
    address.suburb ||
    address.city_district ||
    address.road;

  const city =
    address.city ||
    address.town ||
    address.village ||
    address.county;

  const parts = [
    locality,
    city,
    address.state,
    address.postcode,
  ].filter((part): part is string => Boolean(part));

  const uniqueParts = [...new Set(parts)];

  return uniqueParts.length > 0
    ? uniqueParts.join(", ")
    : result.display_name ?? "Address unavailable";
}

export default function NearbyCommunityExplorer() {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const [location, setLocation] = useState<UserLocation | null>(null);
  const [placeName, setPlaceName] = useState("");
  const [loadingAddress, setLoadingAddress] = useState(false);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [error, setError] = useState("");

  const fetchPlaces = useCallback(
    async (currentLocation: UserLocation) => {
      try {
        setLoadingPlaces(true);

        const params = new URLSearchParams({
          lat: String(currentLocation.latitude),
          lng: String(currentLocation.longitude),
          radius: "3000",
        });

        const response = await fetch(
          `/api/civic-intelligence/nearby?${params.toString()}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to retrieve nearby places."
          );
        }

        setPlaces(result.places ?? []);
      } catch (err) {
        console.error("[CIVIC_NEARBY_PLACES]", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to retrieve nearby places."
        );
      } finally {
        setLoadingPlaces(false);
      }
    },
    []
  );

  const fetchReadableAddress = useCallback(
    async (currentLocation: UserLocation) => {
      try {
        setLoadingAddress(true);
        setPlaceName("");

        const params = new URLSearchParams({
          format: "jsonv2",
          lat: String(currentLocation.latitude),
          lon: String(currentLocation.longitude),
          zoom: "18",
          addressdetails: "1",
        });

        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error("Address lookup failed.");
        }

        const result: ReverseGeocodeResult = await response.json();

        setPlaceName(buildReadableAddress(result));
      } catch (err) {
        console.error("[CIVIC_REVERSE_GEOCODING]", err);
        setPlaceName("Unable to retrieve address name");
      } finally {
        setLoadingAddress(false);
      }
    },
    []
  );

  const findMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }

    setLoadingLocation(true);
    setError("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const currentLocation: UserLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };

        setLocation(currentLocation);
        setLoadingLocation(false);

        await Promise.all([
          fetchReadableAddress(currentLocation),
          fetchPlaces(currentLocation),
        ]);
      },
      (geoError) => {
        setLoadingLocation(false);

        const messages: Record<number, string> = {
          1: "Location permission was denied. Please allow location access in your browser settings.",
          2: "Your current location could not be determined. Please try again.",
          3: "Location request timed out. Please try again.",
        };

        setError(
          messages[geoError.code] ??
            "Unable to access your current location."
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      }
    );
  }, [fetchPlaces, fetchReadableAddress]);

  // Initialize Leaflet map.
  useEffect(() => {
    if (!mapElement.current || mapRef.current) return;

    const map = L.map(mapElement.current, {
      center: [17.385, 78.4867],
      zoom: 13,
      zoomControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    mapRef.current = map;
    markersRef.current = L.layerGroup().addTo(map);

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });

    observer.observe(mapElement.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Render the current location and nearby category-specific markers.
  useEffect(() => {
    const map = mapRef.current;
    const markers = markersRef.current;

    if (!map || !markers) return;

    markers.clearLayers();

    const bounds = L.latLngBounds([]);

    if (location) {
      const userIcon = L.divIcon({
        className: "",
        html: `
          <div style="
            width:22px;
            height:22px;
            border-radius:50%;
            background:#2563eb;
            border:4px solid white;
            box-shadow:0 0 0 7px rgba(37,99,235,.2);
          "></div>
        `,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      L.marker([location.latitude, location.longitude], {
        icon: userIcon,
        zIndexOffset: 1000,
      })
        .bindPopup(`
          <div class="nearby-community-popup">
            <strong class="nearby-community-popup-title">
              Your current location
            </strong>
            <p class="nearby-community-popup-muted" style="margin:5px 0;font-size:12px">
              ${escapeHtml(placeName || "Address lookup in progress")}
            </p>
            <p class="nearby-community-popup-muted" style="margin:5px 0;font-size:12px">
              Accuracy: ±${Math.round(location.accuracy)} metres
            </p>
          </div>
        `)
        .addTo(markers);

      L.circle(
        [location.latitude, location.longitude],
        {
          radius: location.accuracy,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.1,
          weight: 1,
        }
      ).addTo(markers);

      bounds.extend([location.latitude, location.longitude]);
    }

    places.forEach((place) => {
      const style =
        CATEGORY_STYLES[place.category] ?? {
          symbol: "📍",
          color: "#16a34a",
        };

      const icon = L.divIcon({
        className: "",
        html: `
          <div style="
            width:38px;
            height:38px;
            border-radius:50%;
            display:flex;
            align-items:center;
            justify-content:center;
            background:white;
            border:2px solid ${style.color};
            box-shadow:0 2px 8px rgba(0,0,0,.22);
            font-size:21px;
            line-height:1;
          ">${style.symbol}</div>
        `,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
        popupAnchor: [0, -18],
      });

      L.marker([place.latitude, place.longitude], { icon })
        .bindPopup(`
          <div class="nearby-community-popup" style="font-family:Arial,sans-serif;min-width:140px">
            <strong class="nearby-community-popup-title">
              ${escapeHtml(place.name)}
            </strong>
            <p style="
              margin:5px 0 0;
              color:${style.color};
              font-size:12px;
              font-weight:600;
            ">
              ${escapeHtml(place.category.replaceAll("_", " "))}
            </p>
            ${
              place.address
                ? `<p class="nearby-community-popup-muted" style="margin:5px 0 0;font-size:12px">${escapeHtml(place.address)}</p>`
                : ""
            }
          </div>
        `)
        .addTo(markers);

      bounds.extend([place.latitude, place.longitude]);
    });

    if (location && bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [45, 45],
        maxZoom: 16,
      });
    } else if (location) {
      map.setView([location.latitude, location.longitude], 15);
    }
  }, [location, places, placeName]);

  return (
    <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors duration-200 dark:border-slate-700 dark:bg-[#111c31] sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-xl bg-green-50 p-2 text-green-600 dark:bg-emerald-950 dark:text-emerald-400">
              <Crosshair size={20} />
            </div>

            <span className="text-xs font-bold tracking-wider text-green-700 dark:text-emerald-400">
              COMMUNITY EXPLORER
            </span>
          </div>

          <h2 className="text-xl font-bold text-gray-900 dark:text-white sm:text-2xl">
            Explore places near you
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-300">
            Discover nearby community facilities directly on the map.
          </p>
        </div>

        <button
          type="button"
          onClick={findMyLocation}
          disabled={loadingLocation || loadingPlaces}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111c31] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loadingLocation || loadingPlaces ? (
            <RefreshCw size={17} className="animate-spin" />
          ) : (
            <LocateFixed size={17} />
          )}

          {loadingLocation
            ? "Finding location..."
            : loadingPlaces
              ? "Loading map..."
              : location
                ? "Refresh my location"
                : "Find my location"}
        </button>
      </div>

      {location && (
        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/40">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-blue-100 p-2 text-blue-700 dark:bg-blue-900/70 dark:text-blue-300">
              <MapPin size={19} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                Your current location
              </p>

              <p className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                {loadingAddress
                  ? "Finding your area..."
                  : placeName || "Address name unavailable"}
              </p>

              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                GPS coordinates
              </p>

              <p className="mt-1 break-all font-mono text-xs text-blue-800 dark:text-blue-200">
                Latitude: {location.latitude.toFixed(7)}
              </p>

              <p className="mt-1 break-all font-mono text-xs text-blue-800 dark:text-blue-200">
                Longitude: {location.longitude.toFixed(7)}
              </p>

              <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">
                GPS accuracy: approximately ±
                {Math.round(location.accuracy)} metres
              </p>
            </div>
          </div>
        </div>
      )}

      {error && !error.toLowerCase().includes("nearby places") && (
        <div className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-gray-200 dark:border-slate-700">
        <div
          ref={mapElement}
          className="h-[420px] w-full sm:h-[550px] lg:h-[650px]"
        />

        {!location && (
          <div className="absolute inset-0 z-[400] flex items-center justify-center bg-white/75 p-6 text-center backdrop-blur-[2px] dark:bg-[#0b1120]/80">
            <div className="max-w-sm">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-600 dark:bg-emerald-950 dark:text-emerald-400">
                <LocateFixed size={27} />
              </div>

              <p className="font-semibold text-gray-900 dark:text-white">
                Discover your neighbourhood
              </p>

              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-slate-300">
                Allow location access to see your current position and nearby
                community facilities.
              </p>
            </div>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-gray-400 dark:text-slate-400">
        Map data © OpenStreetMap contributors. GPS accuracy depends on your
        device and location settings.
      </p>

      <style jsx global>{`
        .leaflet-container .leaflet-control-zoom {
          border: 1px solid #e2e8f0 !important;
          border-radius: 10px !important;
          overflow: hidden;
          box-shadow: 0 3px 12px rgba(0, 0, 0, 0.2) !important;
        }

        .leaflet-container .leaflet-control-zoom a {
          background: #ffffff !important;
          color: #1e293b !important;
          border-bottom: 1px solid #e2e8f0 !important;
        }

        .leaflet-container .leaflet-control-zoom a:hover {
          background: #f1f5f9 !important;
          color: #0f172a !important;
        }

        .leaflet-container .leaflet-control-zoom a:last-child {
          border-bottom: none !important;
        }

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

        .leaflet-container .nearby-community-popup-title {
          color: #0f172a !important;
        }

        .leaflet-container .nearby-community-popup-muted {
          color: #64748b !important;
        }

        .leaflet-container .leaflet-popup-close-button {
          color: #64748b !important;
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

        .dark .leaflet-container .leaflet-popup-content-wrapper,
        .dark .leaflet-container .leaflet-popup-tip {
          background: #111c31 !important;
          color: #f8fafc !important;
          border-color: #334155 !important;
        }

        .dark .leaflet-container .leaflet-popup-content {
          color: #f8fafc !important;
        }

        .dark .leaflet-container .nearby-community-popup-title {
          color: #f8fafc !important;
        }

        .dark .leaflet-container .nearby-community-popup-muted {
          color: #cbd5e1 !important;
        }

        .dark .leaflet-container .leaflet-popup-close-button {
          color: #cbd5e1 !important;
        }

        .dark .leaflet-container .leaflet-popup-close-button:hover {
          color: #ffffff !important;
        }
      `}</style>
    </section>
  );
}
