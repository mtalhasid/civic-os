import { point } from "@turf/helpers";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { Feature, Polygon, MultiPolygon, GeoJsonProperties } from "geojson";

export interface LocationValidationResult {
  isValid: boolean;
  ward?: {
    wardNo: number;
    wardName: string;
  };
  constituency?: {
    acId: string;
    acNo: number;
    acName: string;
    districtName: string;
  };
  locationSource: "GPS" | "EXIF" | "MANUAL";
  accuracyMeters?: number;
}

interface WardFeature {
  type: "Feature";
  properties: {
    name: string;
    admin_level?: string;
    boundary?: string;
    [key: string]: any;
  };
  geometry: Polygon | MultiPolygon;
}

interface ConstituencyFeature {
  type: "Feature";
  properties: {
    AC_ID: string;
    ac_no: number;
    ac_name: string;
    dist_name: string;
    [key: string]: any;
  };
  geometry: Polygon | MultiPolygon;
}

interface WardCollection {
  type: "FeatureCollection";
  features: WardFeature[];
}

interface ConstituencyCollection {
  type: "FeatureCollection";
  features: ConstituencyFeature[];
}

import fs from "fs";
import path from "path";

let ghmc: WardCollection | null = null;
let telangana: ConstituencyCollection | null = null;

function loadGHMCWards(): WardCollection {
  if (!ghmc) {
    const filePath = path.join(process.cwd(), "public/data/ghmc-wards.geojson");
    const fileContent = fs.readFileSync(filePath, "utf-8");
    ghmc = JSON.parse(fileContent);
  }
  return ghmc!;
}

function loadTelanganaConstituencies(): ConstituencyCollection {
  if (!telangana) {
    const filePath = path.join(process.cwd(), "public/data/telangana-constituencies.geojson");
    const fileContent = fs.readFileSync(filePath, "utf-8");
    telangana = JSON.parse(fileContent);
  }
  return telangana!;
}

export function matchConstituency(lat: number, lng: number) {
  const pt = point([lng, lat]);
  const constituencies = loadTelanganaConstituencies();
  const matched = constituencies.features.find((constituency) =>
    booleanPointInPolygon(
      pt,
      constituency as Feature<Polygon | MultiPolygon>
    )
  );
  if (!matched) return undefined;
  return {
    acId: matched.properties.AC_ID,
    acNo: matched.properties.ac_no,
    acName: matched.properties.ac_name,
    districtName: matched.properties.dist_name,
  };
}

export function validateLocation(
  lat: number,
  lng: number,
  source: "GPS" | "EXIF" | "MANUAL" = "GPS",
  accuracyMeters?: number
): LocationValidationResult {
  const pt = point([lng, lat]);

  const wards = loadGHMCWards();
  const matchedWard = wards.features.find((ward) =>
    booleanPointInPolygon(pt, ward as Feature<Polygon | MultiPolygon>)
  );

  if (!matchedWard) {
    return {
      isValid: false,
      locationSource: source,
      accuracyMeters,
    };
  }

  const wardNameMatch = matchedWard.properties.name.match(/Ward (\d+)\s+(.+)/);
  const wardNo = wardNameMatch ? parseInt(wardNameMatch[1], 10) : 0;
  const wardName = wardNameMatch ? wardNameMatch[2] : matchedWard.properties.name;

  const matchedConstituency = matchConstituency(lat, lng);

  return {
    isValid: true,
    ward: {
      wardNo,
      wardName,
    },
    constituency: matchedConstituency,
    locationSource: source,
    accuracyMeters,
  };
}

export function isApproximatelyInGHMC(lat: number, lng: number): boolean {
  return lat >= 17.2 && lat <= 17.6 && lng >= 78.2 && lng <= 78.7;
}
