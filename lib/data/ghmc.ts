import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

const ghmcSourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  publisher: z.string(),
  date: z.string().nullable(),
});

const ghmcCorporationSchema = z.object({
  id: z.string(),
  name: z.string(),
  zones: z.array(z.string()),
  sourceId: z.string(),
});

const ghmcWardSchema = z.object({
  wardNo: z.number().int(),
  wardName: z.string(),
  corporationId: z.string(),
  zone: z.string(),
  circle: z.string(),
  sourceId: z.string(),
});

const ghmcComplaintChannelSchema = z.object({
  type: z.string(),
  value: z.string().nullable(),
  sourceId: z.string().nullable(),
});

const ghmcCategoryAuthoritySchema = z.object({
  category: z.string(),
  authority: z.string().nullable(),
  wing: z.string().nullable(),
  complaintChannels: z.array(ghmcComplaintChannelSchema),
  sourceId: z.string().nullable(),
});

const ghmcDesignationSchema = z.object({
  title: z.string(),
  role: z.string(),
  sourceId: z.string(),
});

const ghmcMetaSchema = z.object({
  asOf: z.string(),
  sources: z.array(ghmcSourceSchema),
  conflicts: z.array(z.string()),
  unverified: z.array(z.string()),
});

export const ghmcStructureSchema = z.object({
  meta: ghmcMetaSchema,
  corporations: z.array(ghmcCorporationSchema),
  wards: z.array(ghmcWardSchema),
  categoryAuthorities: z.array(ghmcCategoryAuthoritySchema),
  designations: z.array(ghmcDesignationSchema),
});

export type GhmcSource = z.infer<typeof ghmcSourceSchema>;
export type GhmcCorporation = z.infer<typeof ghmcCorporationSchema>;
export type GhmcWard = z.infer<typeof ghmcWardSchema>;
export type GhmcComplaintChannel = z.infer<typeof ghmcComplaintChannelSchema>;
export type GhmcCategoryAuthority = z.infer<typeof ghmcCategoryAuthoritySchema>;
export type GhmcDesignation = z.infer<typeof ghmcDesignationSchema>;
export type GhmcMeta = z.infer<typeof ghmcMetaSchema>;
export type GhmcStructure = z.infer<typeof ghmcStructureSchema>;

const DATA_PATH = path.join(process.cwd(), "lib", "data", "ghmc-structure.json");

export function loadGhmcStructure(): GhmcStructure {
  const raw = readFileSync(DATA_PATH, "utf8");
  return ghmcStructureSchema.parse(JSON.parse(raw));
}
