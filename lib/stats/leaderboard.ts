import { prisma } from "@/lib/prisma";
import { loadRouting } from "@/lib/routing/loadRouting";

export const MIN_SAMPLE = 5;

const UNRESOLVED = new Set([
  "REPORTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED_PENDING_VERIFICATION",
  "REOPENED",
]);

const DAY_MS = 86_400_000;

export interface OverviewStats {
  totalReported: number;
  totalResolved: number;
  totalEscalated: number;
  mlaAcknowledgments: number;
}

export async function getOverviewStats(): Promise<OverviewStats> {
  const [totalReported, totalResolved, totalEscalated, mlaAcknowledgments] =
    await Promise.all([
      prisma.report.count(),
      prisma.report.count({ where: { status: "CONFIRMED_FIXED" } }),
      prisma.report.count({ where: { escalated: true } }),
      prisma.issueTimeline.count({ where: { action: "MLA_ACKNOWLEDGED" } }),
    ]);
  return { totalReported, totalResolved, totalEscalated, mlaAcknowledgments };
}

export function authorityLogoForBody(body: string | null): string | null {
  if (!body) return null;
  const routing = loadRouting();
  const corp = routing.corporations.find((c) => c.code === body);
  if (corp) return corp.photoUrl;
  if (body === "HMWSSB")
    return routing.departments.water_supply_and_sewerage.photoUrl;
  if (body === "TRAFFIC_POLICE")
    return routing.departments.traffic_signals_and_signage.photoUrl;
  if (body === "HYDRAA")
    return routing.departments.drainage_and_flooding.photoUrl;
  return null;
}

export function authorityDisplayName(body: string): string {
  const routing = loadRouting();
  const corp = routing.corporations.find((c) => c.code === body);
  if (corp) return corp.name;
  if (body === "HMWSSB")
    return routing.departments.water_supply_and_sewerage.authorityName;
  if (body === "TRAFFIC_POLICE")
    return routing.departments.traffic_signals_and_signage.authorityName;
  if (body === "HYDRAA") return "HYDRAA";
  return body;
}

export function authorityTypeLabel(body: string): string {
  const routing = loadRouting();
  if (routing.corporations.some((c) => c.code === body))
    return "Municipal corporation";
  if (body === "TRAFFIC_POLICE") return "Police";
  return "State agency";
}

const KNOWN_BODIES = ["GHMC", "CMC", "MMC", "HMWSSB", "TRAFFIC_POLICE"];

export interface DepartmentStatRow {
  body: string;
  name: string;
  type: string;
  photoUrl: string | null;
  total: number;
  resolved: number;
  open: number;
  overdue: number;
  reopened: number;
  resolutionRate: number;
  avgDaysToResolve: number | null;
}

interface ReportRow {
  id: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  dueAt: Date | null;
  escalated: boolean;
  assignedMlaId: string | null;
  authorityBody: string | null;
  authorityName: string | null;
  authorityPhotoUrl: string | null;
}

async function fetchReportRows(): Promise<ReportRow[]> {
  const reports = await prisma.report.findMany({
    select: {
      id: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      dueAt: true,
      escalated: true,
      assignedMlaId: true,
      assignedAuthority: {
        select: { authorityBody: true, name: true, photoUrl: true },
      },
    },
  });
  return reports.map((r) => ({
    id: r.id,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    dueAt: r.dueAt,
    escalated: r.escalated,
    assignedMlaId: r.assignedMlaId,
    authorityBody: r.assignedAuthority?.authorityBody ?? null,
    authorityName: r.assignedAuthority?.name ?? null,
    authorityPhotoUrl: r.assignedAuthority?.photoUrl ?? null,
  }));
}

async function fetchTimelineEvents() {
  return prisma.issueTimeline.findMany({
    where: {
      action: {
        in: [
          "ESCALATED",
          "MLA_NOTIFIED",
          "MLA_ACKNOWLEDGED",
          "MLA_FORWARDED",
          "MLA_FOLLOWED_UP",
          "CITIZEN_REOPENED",
        ],
      },
    },
    select: { issueId: true, action: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}

function isOverdue(r: ReportRow, now: number): boolean {
  return (
    UNRESOLVED.has(r.status) && r.dueAt !== null && r.dueAt.getTime() < now
  );
}

export async function getDepartmentStats(): Promise<DepartmentStatRow[]> {
  const [reports, events] = await Promise.all([
    fetchReportRows(),
    fetchTimelineEvents(),
  ]);
  const now = Date.now();

  const reopenedIds = new Set(
    events.filter((e) => e.action === "CITIZEN_REOPENED").map((e) => e.issueId)
  );

  const bodies = new Set<string>(KNOWN_BODIES);
  for (const r of reports) {
    if (r.authorityBody) bodies.add(r.authorityBody);
  }

  const rows = new Map<string, DepartmentStatRow>();
  for (const body of bodies) {
    rows.set(body, {
      body,
      name: authorityDisplayName(body),
      type: authorityTypeLabel(body),
      photoUrl: authorityLogoForBody(body),
      total: 0,
      resolved: 0,
      open: 0,
      overdue: 0,
      reopened: 0,
      resolutionRate: 0,
      avgDaysToResolve: null,
    });
  }

  const resolveSums = new Map<string, { sum: number; count: number }>();

  for (const r of reports) {
    const body = r.authorityBody;
    if (!body) continue;
    const row = rows.get(body);
    if (!row) continue;

    if (r.authorityName && !KNOWN_BODIES.includes(body)) {
      row.name = r.authorityName;
    }
    if (r.authorityPhotoUrl && !row.photoUrl) {
      row.photoUrl = r.authorityPhotoUrl;
    }

    row.total += 1;
    if (r.status === "CONFIRMED_FIXED") {
      row.resolved += 1;
      const days =
        (r.updatedAt.getTime() - r.createdAt.getTime()) / DAY_MS;
      const acc = resolveSums.get(body) ?? { sum: 0, count: 0 };
      acc.sum += days;
      acc.count += 1;
      resolveSums.set(body, acc);
    } else if (UNRESOLVED.has(r.status)) {
      row.open += 1;
      if (isOverdue(r, now)) row.overdue += 1;
    }
    if (reopenedIds.has(r.id)) row.reopened += 1;
  }

  for (const row of rows.values()) {
    row.resolutionRate =
      row.total > 0 ? (row.resolved / row.total) * 100 : 0;
    const acc = resolveSums.get(row.body);
    row.avgDaysToResolve = acc && acc.count > 0 ? acc.sum / acc.count : null;
  }

  return [...rows.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name)
  );
}

export interface ConstituencyOutcome {
  body: string;
  name: string;
  resolved: number;
  open: number;
  overdue: number;
}

export interface MlaResponsivenessRow {
  mlaId: string;
  name: string;
  constituency: string;
  photoUrl: string | null;
  slug: string;
  escalated: number;
  acknowledged: number;
  ackRate: number;
  medianAckHours: number | null;
  followUps: number;
  noResponse: number;
  outcomes: ConstituencyOutcome[];
  ranked: boolean;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function constituencyToSlug(constituency: string): string {
  return constituency
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export async function getMlaResponsiveness(): Promise<MlaResponsivenessRow[]> {
  const [reports, events, mlas] = await Promise.all([
    fetchReportRows(),
    fetchTimelineEvents(),
    prisma.mla.findMany({
      select: { id: true, name: true, constituency: true, photoUrl: true },
    }),
  ]);
  const now = Date.now();

  const eventsByIssue = new Map<string, typeof events>();
  for (const e of events) {
    const list = eventsByIssue.get(e.issueId) ?? [];
    list.push(e);
    eventsByIssue.set(e.issueId, list);
  }

  const reportsByMla = new Map<string, ReportRow[]>();
  for (const r of reports) {
    if (!r.assignedMlaId) continue;
    const list = reportsByMla.get(r.assignedMlaId) ?? [];
    list.push(r);
    reportsByMla.set(r.assignedMlaId, list);
  }

  const rows: MlaResponsivenessRow[] = [];

  for (const m of mlas) {
    const constituency = m.constituency ?? "Unknown";
    const own = reportsByMla.get(m.id) ?? [];

    let escalated = 0;
    let acknowledged = 0;
    let followUps = 0;
    let noResponse = 0;
    const ackLatencies: number[] = [];
    const outcomeMap = new Map<string, ConstituencyOutcome>();

    for (const r of own) {
      const evs = eventsByIssue.get(r.id) ?? [];
      const escEvent = evs.find((e) => e.action === "ESCALATED");
      const notifiedEvent = evs.find((e) => e.action === "MLA_NOTIFIED");
      const ackEvent = evs.find((e) => e.action === "MLA_ACKNOWLEDGED");
      const isEscalated = r.escalated || !!escEvent;

      followUps += evs.filter((e) => e.action === "MLA_FOLLOWED_UP").length;

      if (r.authorityBody) {
        const o =
          outcomeMap.get(r.authorityBody) ??
          {
            body: r.authorityBody,
            name:
              r.authorityName ?? authorityDisplayName(r.authorityBody),
            resolved: 0,
            open: 0,
            overdue: 0,
          };
        if (r.status === "CONFIRMED_FIXED") o.resolved += 1;
        else if (UNRESOLVED.has(r.status)) {
          o.open += 1;
          if (isOverdue(r, now)) o.overdue += 1;
        }
        outcomeMap.set(r.authorityBody, o);
      }

      if (!isEscalated) continue;
      escalated += 1;

      if (ackEvent) {
        acknowledged += 1;
        const base = escEvent ?? notifiedEvent;
        if (base) {
          const hours =
            (ackEvent.createdAt.getTime() - base.createdAt.getTime()) /
            3_600_000;
          if (hours >= 0) ackLatencies.push(hours);
        }
      } else {
        noResponse += 1;
      }
    }

    rows.push({
      mlaId: m.id,
      name: m.name,
      constituency,
      photoUrl: m.photoUrl,
      slug: constituencyToSlug(constituency),
      escalated,
      acknowledged,
      ackRate: escalated > 0 ? (acknowledged / escalated) * 100 : 0,
      medianAckHours: median(ackLatencies),
      followUps,
      noResponse,
      outcomes: [...outcomeMap.values()].sort(
        (a, b) => b.resolved + b.open - (a.resolved + a.open)
      ),
      ranked: escalated >= MIN_SAMPLE,
    });
  }

  return rows;
}
