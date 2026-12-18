import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

const nullableString = z.string().nullable();

const corporationSchema = z.object({
  code: z.string(),
  name: z.string(),
  zones: z.array(z.string()),
  circleCount: z.number(),
  wardCount: z.number(),
  generalHelpline: nullableString,
  grievancePortal: nullableString,
  photoUrl: nullableString,
});

const departmentSchema = z.object({
  category: z.string(),
  authorityType: z.enum(["corporation_wing", "state_agency", "police"]),
  authorityName: z.string(),
  helpline: nullableString,
  portalOrApp: nullableString,
  slaHours: z.number().nullable(),
  notes: z.string(),
  photoUrl: nullableString,
});

const constituencyZoneSchema = z.object({
  constituency: z.string(),
  corporation: z.string(),
  zone: z.string(),
  confidence: z.string(),
});

const demoWardSchema = z.object({
  locality: z.string(),
  wardNumber2026: z.number().int().nullable(),
  wardName: nullableString,
  circle: nullableString,
  zone: z.string(),
  corporation: z.string(),
  source: z.string(),
});

export const routingSchema = z.object({
  corporations: z.array(corporationSchema),
  departments: z.record(z.string(), departmentSchema),
  constituencyZones: z.array(constituencyZoneSchema),
  demoWards: z.array(demoWardSchema),
});

export type RoutingCorporation = z.infer<typeof corporationSchema>;
export type RoutingDepartment = z.infer<typeof departmentSchema>;
export type RoutingDepartmentKey = string;
export type ConstituencyZone = z.infer<typeof constituencyZoneSchema>;
export type RoutingData = z.infer<typeof routingSchema>;

const DATA_PATH = path.join(process.cwd(), "lib", "data", "routing.json");

function normalizePhotoUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("./public/")) return `/${url.slice("./public/".length)}`;
  return url;
}

let cache: RoutingData | null = null;

export function loadRouting(): RoutingData {
  if (cache) return cache;
  const raw = JSON.parse(readFileSync(DATA_PATH, "utf8"));
  const parsed = routingSchema.parse(raw);
  for (const corp of parsed.corporations) {
    corp.photoUrl = normalizePhotoUrl(corp.photoUrl);
  }
  for (const dept of Object.values(parsed.departments)) {
    dept.photoUrl = normalizePhotoUrl(dept.photoUrl);
  }
  cache = parsed;
  return parsed;
}
