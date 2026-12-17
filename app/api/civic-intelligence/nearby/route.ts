
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OVERPASS_ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

const MAX_RADIUS = 5000;
const MIN_RADIUS = 500;
const DEFAULT_RADIUS = 3000;
const REQUEST_TIMEOUT = 25000;

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
};

type OverpassResponse = {
  elements: OverpassElement[];
};

function classifyPlace(tags: Record<string, string>) {
  const amenity = tags.amenity?.toLowerCase();
  const religion = tags.religion?.toLowerCase();
  const building = tags.building?.toLowerCase();
  const shop = tags.shop?.toLowerCase();
  const leisure = tags.leisure?.toLowerCase();
  const landuse = tags.landuse?.toLowerCase();

  if (
    amenity === "mosque" ||
    building === "mosque" ||
    religion === "muslim"
  ) {
    return "MOSQUE";
  }

  if (
    amenity === "temple" ||
    building === "temple" ||
    religion === "hindu"
  ) {
    return "TEMPLE";
  }

  if (
    amenity === "church" ||
    building === "church" ||
    religion === "christian"
  ) {
    return "CHURCH";
  }

  if (amenity === "place_of_worship") {
    return "PLACE_OF_WORSHIP";
  }

  if (leisure === "playground") {
    return "PLAYGROUND";
  }

  if (
    leisure === "park" ||
    leisure === "garden" ||
    landuse === "recreation_ground"
  ) {
    return "PARK";
  }

  if (
    amenity === "community_centre" ||
    amenity === "social_centre" ||
    amenity === "community_hall"
  ) {
    return "COMMUNITY_HALL";
  }

  if (
    amenity === "pharmacy" ||
    shop === "chemist" ||
    shop === "pharmacy"
  ) {
    return "PHARMACY";
  }

  if (
    shop === "convenience" ||
    shop === "general" ||
    shop === "supermarket"
  ) {
    return "GENERAL_STORE";
  }

  return null;
}

function buildOverpassQuery(
  latitude: number,
  longitude: number,
  radius: number
) {
  return `
    [out:json][timeout:25];
    (
      node["amenity"="place_of_worship"](around:${radius},${latitude},${longitude});
      way["amenity"="place_of_worship"](around:${radius},${latitude},${longitude});
      relation["amenity"="place_of_worship"](around:${radius},${latitude},${longitude});

      node["amenity"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});
      way["amenity"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});
      relation["amenity"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});

      node["building"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});
      way["building"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});
      relation["building"~"^(mosque|temple|church)$"](around:${radius},${latitude},${longitude});

      node["religion"~"^(muslim|hindu|christian)$"](around:${radius},${latitude},${longitude});
      way["religion"~"^(muslim|hindu|christian)$"](around:${radius},${latitude},${longitude});
      relation["religion"~"^(muslim|hindu|christian)$"](around:${radius},${latitude},${longitude});

      node["leisure"~"^(playground|park|garden)$"](around:${radius},${latitude},${longitude});
      way["leisure"~"^(playground|park|garden)$"](around:${radius},${latitude},${longitude});
      relation["leisure"~"^(playground|park|garden)$"](around:${radius},${latitude},${longitude});

      node["landuse"="recreation_ground"](around:${radius},${latitude},${longitude});
      way["landuse"="recreation_ground"](around:${radius},${latitude},${longitude});
      relation["landuse"="recreation_ground"](around:${radius},${latitude},${longitude});

      node["amenity"~"^(community_centre|social_centre|community_hall|pharmacy)$"](around:${radius},${latitude},${longitude});
      way["amenity"~"^(community_centre|social_centre|community_hall|pharmacy)$"](around:${radius},${latitude},${longitude});
      relation["amenity"~"^(community_centre|social_centre|community_hall|pharmacy)$"](around:${radius},${latitude},${longitude});

      node["shop"~"^(chemist|pharmacy|convenience|general|supermarket)$"](around:${radius},${latitude},${longitude});
      way["shop"~"^(chemist|pharmacy|convenience|general|supermarket)$"](around:${radius},${latitude},${longitude});
      relation["shop"~"^(chemist|pharmacy|convenience|general|supermarket)$"](around:${radius},${latitude},${longitude});
    );
    out center tags;
  `;
}

async function queryOverpass(
  endpoint: string,
  query: string
): Promise<OverpassResponse> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "CIVICOS-Community-Explorer/1.0",
      Accept: "application/json",
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`${endpoint} returned HTTP ${response.status}`);
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("json")) {
    const body = await response.text();

    throw new Error(
      `${endpoint} returned a non-JSON response: ${body.slice(0, 150)}`
    );
  }

  const result: unknown = await response.json();

  if (
    !result ||
    typeof result !== "object" ||
    !("elements" in result) ||
    !Array.isArray(result.elements)
  ) {
    throw new Error("Overpass returned an invalid response.");
  }

  return result as OverpassResponse;
}

function normalizePlaces(elements: OverpassElement[]) {
  const uniquePlaces = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      latitude: number;
      longitude: number;
      address: string;
      religion: string | null;
      openingHours: string | null;
      phone: string | null;
    }
  >();

  for (const element of elements) {
    const tags = element.tags ?? {};
    const category = classifyPlace(tags);

    if (!category) continue;

    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;

    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      continue;
    }

    const id = `${element.type}-${element.id}`;

    const name =
      tags.name ||
      tags["name:en"] ||
      tags.brand ||
      tags.operator ||
      category.replaceAll("_", " ");

    const address = [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"],
      tags["addr:city"],
    ]
      .filter(Boolean)
      .join(", ");

    uniquePlaces.set(id, {
      id,
      name,
      category,
      latitude,
      longitude,
      address,
      religion: tags.religion ?? null,
      openingHours: tags.opening_hours ?? null,
      phone: tags.phone ?? tags["contact:phone"] ?? null,
    });
  }

  return Array.from(uniquePlaces.values());
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  const latitude = Number(searchParams.get("lat"));
  const longitude = Number(searchParams.get("lng"));

  const requestedRadius = Number(
    searchParams.get("radius") ?? DEFAULT_RADIUS
  );

  const radius = Number.isFinite(requestedRadius)
    ? Math.min(Math.max(requestedRadius, MIN_RADIUS), MAX_RADIUS)
    : DEFAULT_RADIUS;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { error: "Valid latitude and longitude are required." },
      { status: 400 }
    );
  }

  const query = buildOverpassQuery(latitude, longitude, radius);
  let lastError: unknown = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.info(
        `[CIVIC_NEARBY_PLACES] Trying ${endpoint}`
      );

      const result = await queryOverpass(endpoint, query);
      const places = normalizePlaces(result.elements);

      console.info(
        `[CIVIC_NEARBY_PLACES] Found ${places.length} places using ${endpoint}`
      );

      return NextResponse.json({
        radiusMeters: radius,
        count: places.length,
        places,
        source: "OpenStreetMap",
        attribution: "© OpenStreetMap contributors",
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      lastError = error;

      console.error(
        `[CIVIC_NEARBY_PLACES] Endpoint failed: ${endpoint}`,
        error
      );
    }
  }

  console.error(
    "[CIVIC_NEARBY_PLACES] All Overpass endpoints failed:",
    lastError
  );

  return NextResponse.json(
    {
      error:
        "Nearby places services are temporarily unavailable. Please try again shortly.",
      places: [],
      source: "OpenStreetMap",
    },
    { status: 502 }
  );
}
