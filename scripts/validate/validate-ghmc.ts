import { readFileSync } from "node:fs";
import path from "node:path";

import { ReportCategory } from "@prisma/client";

import type { GhmcStructure } from "../../lib/data/ghmc";

const data: GhmcStructure = JSON.parse(
  readFileSync(path.join(process.cwd(), "lib", "data", "ghmc-structure.json"), "utf8")
);

function isOfficialGovernmentUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "gov.in" || host.endsWith(".gov.in") || host.endsWith(".gov");
  } catch {
    return false;
  }
}

function walkNulls(value: unknown, path: string, out: string[]) {
  if (value === null) {
    out.push(path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkNulls(v, `${path}[${i}]`, out));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      walkNulls(v, path ? `${path}.${k}` : k, out);
    }
  }
}

const lines: string[] = [];
const p = (s = "") => lines.push(s);

p("=== GHMC structure validation report ===");
p(`asOf: ${data.meta.asOf}`);
p("");

p("-- Counts --");
p(`corporations: ${data.corporations.length}`);
for (const c of data.corporations) {
  const wards = data.wards.filter((w) => w.corporationId === c.id);
  const zones = new Set(wards.map((w) => w.zone));
  const circles = new Set(wards.map((w) => w.circle));
  p(
    `  ${c.id} (${c.name}): zones=${c.zones.length} (distinct ward zones=${zones.size}), circles=${circles.size}, wards=${wards.length}`
  );
  p(`    zones: ${c.zones.join(", ")}`);
}
p(`total wards: ${data.wards.length}`);
p("");

p("-- wardNo duplicates / gaps --");
const seen = new Map<number, number[]>();
data.wards.forEach((w, i) => {
  const arr = seen.get(w.wardNo) ?? [];
  arr.push(i);
  seen.set(w.wardNo, arr);
});
const dupes = [...seen.entries()].filter(([, idx]) => idx.length > 1);
if (dupes.length === 0) p("no duplicate wardNo values");
else
  for (const [no, idx] of dupes)
    p(`duplicate wardNo ${no} at ward indices ${idx.join(", ")}`);
const min = Math.min(...data.wards.map((w) => w.wardNo));
const max = Math.max(...data.wards.map((w) => w.wardNo));
const missing = [];
for (let n = min; n <= max; n++) if (!seen.has(n)) missing.push(n);
p(`wardNo range: ${min}..${max}; missing values in range: ${missing.length ? missing.join(", ") : "none"}`);
p("");

p("-- sourceId referential integrity --");
const sourceIds = new Set(data.meta.sources.map((s) => s.id));
const records: { label: string; sourceId: string | null }[] = [];
data.corporations.forEach((c, i) => records.push({ label: `corporations[${i}] (${c.id})`, sourceId: c.sourceId }));
data.wards.forEach((w, i) => records.push({ label: `wards[${i}] wardNo=${w.wardNo}`, sourceId: w.sourceId }));
data.categoryAuthorities.forEach((c, i) => records.push({ label: `categoryAuthorities[${i}] (${c.category})`, sourceId: c.sourceId }));
data.designations.forEach((d, i) => records.push({ label: `designations[${i}] (${d.title})`, sourceId: d.sourceId }));
for (const ca of data.categoryAuthorities)
  ca.complaintChannels.forEach((ch, i) =>
    records.push({ label: `categoryAuthorities[${ca.category}].complaintChannels[${i}] (${ch.type})`, sourceId: ch.sourceId })
  );
const badRefs = records.filter((r) => r.sourceId !== null && !sourceIds.has(r.sourceId));
const nullRefs = records.filter((r) => r.sourceId === null);
p(`records checked: ${records.length}`);
p(`sourceIds not present in meta.sources: ${badRefs.length}`);
badRefs.forEach((r) => p(`  ${r.label} -> ${r.sourceId}`));
p(`records with null sourceId: ${nullRefs.length}`);
nullRefs.forEach((r) => p(`  ${r.label}`));
p("");

p("-- ReportCategory enum coverage --");
const covered = new Set(data.categoryAuthorities.map((c) => c.category));
const enumValues = Object.values(ReportCategory);
const missingCats = enumValues.filter((c) => !covered.has(c));
const extraCats = [...covered].filter((c) => !enumValues.includes(c as ReportCategory));
p(`enum values: ${enumValues.length}; categoryAuthorities entries: ${data.categoryAuthorities.length}`);
p(`enum categories missing an entry: ${missingCats.length ? missingCats.join(", ") : "none"}`);
p(`entries not in enum: ${extraCats.length ? extraCats.join(", ") : "none"}`);
p("");

p("-- null values --");
const nullPaths: string[] = [];
walkNulls(data, "", nullPaths);
p(`total nulls: ${nullPaths.length}`);
nullPaths.forEach((n) => p(`  ${n}`));
p("");

p("-- meta.unverified --");
data.meta.unverified.forEach((u, i) => p(`  [${i + 1}] ${u}`));
p("");

p("-- meta.conflicts --");
data.meta.conflicts.forEach((c, i) => p(`  [${i + 1}] ${c}`));
p("");

p("-- sources: official government domain vs mirror --");
for (const s of data.meta.sources) {
  const official = isOfficialGovernmentUrl(s.url);
  let host = s.url;
  try {
    host = new URL(s.url).hostname;
  } catch {}
  p(`  ${s.id}: ${official ? "OFFICIAL" : "MIRROR"} | ${host} | ${s.title}`);
}

console.log(lines.join("\n"));
