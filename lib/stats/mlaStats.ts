import { prisma } from "@/lib/prisma";
import { AREA_TO_MLA } from "@/lib/data/areaToMla";

const UNRESOLVED_STATUSES = [
  "REPORTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED_PENDING_VERIFICATION",
  "REOPENED",
] as const;

export type MlaStatsRow = {
  mlaName: string;
  constituency: string;
  photoUrl: string | null;
  slug: string;
  totalIssues: number;
  confirmedFixed: number;
  pending: number;
  reopened: number;
  rejected: number;
  resolutionRate: number;
  avgResolutionDays: number | null;
  ignoredCount: number; 
};

function constituencyToSlug(constituency: string): string {
  return constituency
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export function normalizeConstituencyKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\((sc|st)\)/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export async function findMlaRecordByConstituency(
  constituencyName: string | null | undefined
): Promise<{ id: string; name: string; constituency: string } | null> {
  if (!constituencyName) return null;
  const targetKey = normalizeConstituencyKey(constituencyName);
  if (!targetKey) return null;

  const mlas = await prisma.mla.findMany({
    select: { id: true, name: true, constituency: true },
  });

  const match = mlas.find(
    (m) => m.constituency && normalizeConstituencyKey(m.constituency) === targetKey
  );
  if (!match || !match.constituency) return null;

  return {
    id: match.id,
    name: match.name,
    constituency: match.constituency,
  };
}

export function slugToConstituency(slug: string): string | null {
  const match = AREA_TO_MLA.find(
    (a) => constituencyToSlug(a.constituency) === slug
  );
  return match?.constituency ?? null;
}

export async function getMlaBySlug(slug: string): Promise<{ id: string | null; mlaName: string; constituency: string; photoUrl: string | null } | null> {
  const dbMlas = await prisma.mla.findMany({
    select: { id: true, name: true, constituency: true, photoUrl: true },
  });

  const dbMatch = dbMlas.find(
    (m) => m.constituency && constituencyToSlug(m.constituency) === slug
  );
  if (dbMatch && dbMatch.constituency) {
    return {
      id: dbMatch.id,
      mlaName: dbMatch.name,
      constituency: dbMatch.constituency,
      photoUrl: dbMatch.photoUrl ?? null,
    };
  }

  const fallback = AREA_TO_MLA.find(
    (a) => constituencyToSlug(a.constituency) === slug
  );
  if (!fallback) return null;

  return {
    id: null,
    mlaName: fallback.mla_name,
    constituency: fallback.constituency,
    photoUrl: null,
  };
}

export function getConstituencySlugs(): string[] {
  const seen = new Set<string>();
  const slugs: string[] = [];
  for (const a of AREA_TO_MLA) {
    const s = constituencyToSlug(a.constituency);
    if (!seen.has(s)) {
      seen.add(s);
      slugs.push(s);
    }
  }
  return slugs;
}

export async function getMlaStatsFromReports(): Promise<MlaStatsRow[]> {
  const [reports, mlas] = await Promise.all([
    prisma.report.findMany({
      where: {
        assignedMlaId: { not: null },
      },
      select: {
        assignedMlaId: true,
        mlaName: true,
        constituencyName: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.mla.findMany({
      select: {
        id: true,
        name: true,
        constituency: true,
        photoUrl: true,
      },
      orderBy: {
        constituency: "asc",
      },
    }),
  ]);

  const byMlaId = new Map<string, MlaStatsRow>();

  for (const m of mlas) {
    const constituency = m.constituency ?? "Unknown";
    byMlaId.set(m.id, {
      mlaName: m.name,
      constituency,
      photoUrl: m.photoUrl,
      slug: constituencyToSlug(constituency),
      totalIssues: 0,
      confirmedFixed: 0,
      pending: 0,
      reopened: 0,
      rejected: 0,
      resolutionRate: 0,
      avgResolutionDays: null,
      ignoredCount: 0,
    });
  }

  for (const r of reports) {
    const mlaId = r.assignedMlaId!;
    const row = byMlaId.get(mlaId);
    if (!row) continue;

    row.totalIssues += 1;

    if (r.status === "CONFIRMED_FIXED") {
      row.confirmedFixed += 1;
      const days = (new Date(r.updatedAt).getTime() - new Date(r.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      row.avgResolutionDays = row.avgResolutionDays === null ? days : (row.avgResolutionDays + days) / 2;
    } else if (UNRESOLVED_STATUSES.includes(r.status as any)) {
      row.pending += 1;
      const age = (Date.now() - new Date(r.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      if (age >= 30) row.ignoredCount += 1;
    }

    if (r.status === "REOPENED") row.reopened += 1;
    if (r.status === "REJECTED") row.rejected += 1;
  }

  const result = Array.from(byMlaId.values());
  for (const row of result) {
    row.resolutionRate = row.totalIssues > 0 ? (row.confirmedFixed / row.totalIssues) * 100 : 0;
  }

  return result;
}
