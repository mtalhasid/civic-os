
import { NextResponse } from "next/server";

type Coordinates = {
  lat: number;
  lng: number;
};

type OSRMRoute = {
  distance: number;
  duration: number;
  geometry: {
    coordinates: [number, number][];
  };
};

async function geocode(place: string): Promise<Coordinates | null> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    `${place} Hyderabad India`
  )}&format=json&limit=1`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "CIVICOS/1.0 civic-governance-platform",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) return null;

  const data = await res.json();

  if (!data[0]) return null;

  return {
    lat: parseFloat(data[0].lat),
    lng: parseFloat(data[0].lon),
  };
}

function formatRoute(route: OSRMRoute, index: number) {
  return {
    id: `route-${index + 1}`,
    routePoints: route.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => [lat, lng] as [number, number]
    ),
    totalDistance: route.distance,
    totalDuration: route.duration,
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const source =
      typeof body.source === "string" ? body.source.trim() : "";
    const destination =
      typeof body.destination === "string" ? body.destination.trim() : "";

    if (!source || !destination) {
      return NextResponse.json(
        { error: "Source and destination required" },
        { status: 400 }
      );
    }

    if (source.length > 150 || destination.length > 150) {
      return NextResponse.json(
        { error: "Location names must be under 150 characters" },
        { status: 400 }
      );
    }

    // Geocode source and destination.
    const srcCoords = await geocode(source);

    // Respect Nominatim's public service usage policy.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const dstCoords = await geocode(destination);

    if (!srcCoords) {
      return NextResponse.json(
        { error: `Could not find location: "${source}"` },
        { status: 400 }
      );
    }

    if (!dstCoords) {
      return NextResponse.json(
        { error: `Could not find location: "${destination}"` },
        { status: 400 }
      );
    }

    // Request alternative driving routes from OSRM.
    const osrmUrl =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${srcCoords.lng},${srcCoords.lat};${dstCoords.lng},${dstCoords.lat}` +
      `?overview=full&geometries=geojson&alternatives=true&steps=false`;

    const osrmRes = await fetch(osrmUrl, {
      signal: AbortSignal.timeout(20000),
    });

    if (!osrmRes.ok) {
      return NextResponse.json(
        { error: "Routing service is temporarily unavailable" },
        { status: 502 }
      );
    }

    const osrmData = await osrmRes.json();

    if (osrmData.code !== "Ok" || !osrmData.routes?.length) {
      return NextResponse.json(
        {
          error:
            "Could not calculate a driving route between these locations",
        },
        { status: 400 }
      );
    }

    const availableRoutes: OSRMRoute[] = osrmData.routes.slice(0, 3);

    const routes = availableRoutes.map((route, index) =>
      formatRoute(route, index)
    );

    // Preserve the original response fields for existing frontend code.
    const primaryRoute = routes[0];

    return NextResponse.json({
      ...primaryRoute,
      routes,
      sourceCoords: srcCoords,
      destCoords: dstCoords,
    });
  } catch (error) {
    console.error("Smart Route API error:", error);

    return NextResponse.json(
      { error: "Routing failed - please try again" },
      { status: 500 }
    );
  }
}
