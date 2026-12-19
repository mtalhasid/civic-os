import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Dashboard" };
import { requireServerSession } from "@/lib/auth/server";
import { escalateIfOverdue, UNRESOLVED_STATUSES } from "@/lib/reports/escalation";
import { computeWardCounts } from "@/lib/stats/wardCounts";
import { getMlaStatsFromReports } from "@/lib/stats/mlaStats";
import { AREA_TO_MLA } from "@/lib/data/areaToMla";
import { REPORT_CATEGORIES } from "@/lib/reports/categories";
import DashboardMapWrapper from "@/app/(pages)/dashboard/_components/DashboardMapWrapper";
import DashboardCharts from "@/app/(pages)/dashboard/_components/DashboardCharts";
import FeedCard from "@/app/(pages)/dashboard/_components/FeedCard";
import ReportsGlobalMapClient from "@/app/(pages)/reports/_components/ReportsGlobalMapClient";
import CompareMapWrapper from "@/app/(pages)/dashboard/_components/CompareMapWrapper";
import { getStatusStyle } from "@/lib/ui/styleHelpers";
import CitizenRewards from "./_components/CitizenRewards";
import {
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MapPin,
  Map as MapIcon,
  Trophy,
  TrendingUp,
  TrendingDown,
  Filter,
  ChevronRight,
  ArrowLeftRight,
  GitCompare,
} from "lucide-react";

const STATUS_CONFIG: Record<string, { label: string }> = {
  REPORTED: { label: "Reported" },
  ASSIGNED: { label: "Assigned" },
  IN_PROGRESS: { label: "In Progress" },
  RESOLVED_PENDING_VERIFICATION: { label: "Pending Verification" },
  CONFIRMED_FIXED: { label: "Confirmed Fixed" },
  REOPENED: { label: "Reopened" },
  REJECTED: { label: "Rejected" },
};

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All Status" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "resolved", label: "Resolved" },
  { value: "reopened", label: "Reopened" },
] as const;

const SORT_OPTIONS = [
  { value: "latest", label: "Newest First" },
  { value: "upvoted", label: "Most Upvoted" },
  { value: "oldest-unresolved", label: "Oldest Unresolved" },
] as const;

const PAGE_SIZE = 12;
const uniqueAreas = [...new Set(AREA_TO_MLA.map((a) => a.area))].sort();

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    category?: string;
    status?: string;
    page?: string;
    ward1?: string;
    ward2?: string;
  }>;
}) {
  const params = await searchParams;

  const feedSort = (SORT_OPTIONS.find((s) => s.value === params.sort)?.value ??
    "latest") as (typeof SORT_OPTIONS)[number]["value"];
  const feedCategory = params.category ?? "";
  const feedStatus = params.status ?? "";
  const feedPage = Math.max(1, parseInt(params.page ?? "1", 10));

  const area1 = params.ward1 || uniqueAreas[0];
  const area2 = params.ward2 || (uniqueAreas[1] ?? uniqueAreas[0]);

  const session = await requireServerSession();
  const user = session?.user as
    | {
        id: string;
        name: string;
        role: string;
        authorityBody?: string | null;
        mlaId?: string | null;
      }
    | undefined;
  const userId = user?.id ?? null;

  const overdueReports = await prisma.report.findMany({
    where: {
      escalated: false,
      dueAt: { lt: new Date() },
      status: { in: [...UNRESOLVED_STATUSES] },
    },
    select: {
      id: true,
      status: true,
      dueAt: true,
      escalated: true,
      mlaName: true,
      constituencyName: true,
    },
    take: 100,
  });
  await Promise.all(overdueReports.map((r) => escalateIfOverdue(r)));

  let authorityReports: any[] = [];
  if (user?.role === "AUTHORITY" && user?.id) {
    const isMla = user.authorityBody === "MLA";
    authorityReports = await prisma.report.findMany({
      where: isMla
        ? user.mlaId
          ? { assignedMlaId: user.mlaId }
          : { id: "__none__" }
        : { assignedAuthorityId: user.id },
      orderBy: { createdAt: "asc" },
      take: 20,
      include: { images: { where: { isMain: true }, take: 1 } },
    });
  }

  const [
    totalReports,
    resolvedThisMonth,
    allReports,
    confirmedReports,
    userCount,
  ] = await Promise.all([
    prisma.report.count(),
    prisma.report.count({
      where: {
        status: "CONFIRMED_FIXED",
        updatedAt: {
          gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        },
      },
    }),
    prisma.report.findMany({
      where: { latitude: { not: null }, longitude: { not: null } },
      select: { id: true, latitude: true, longitude: true, status: true },
    }),
    prisma.report.findMany({
      where: { status: "CONFIRMED_FIXED" },
      select: { createdAt: true, updatedAt: true },
    }),
    prisma.user.count(),
  ]);

  const avgResolutionDays =
    confirmedReports.length > 0
      ? confirmedReports.reduce((sum: number, r: any) => {
          return (
            sum +
            (new Date(r.updatedAt).getTime() -
              new Date(r.createdAt).getTime()) /
              (1000 * 60 * 60 * 24)
          );
        }, 0) / confirmedReports.length
      : null;

  const mlaCount = await prisma.report
    .groupBy({
      by: ["constituencyName"],
      where: { constituencyName: { not: null } },
    })
    .then((g: any[]) => g.length);

  const fullReportsForMap = await prisma.report.findMany({
    where: { latitude: { not: null }, longitude: { not: null } },
    select: {
      id: true,
      title: true,
      areaName: true,
      category: true,
      status: true,
      latitude: true,
      longitude: true,
    },
  });
  const mapReports = fullReportsForMap
    .filter((r: any) => r.latitude != null && r.longitude != null)
    .map((r: any) => ({
      id: r.id,
      title: r.title,
      areaName: r.areaName,
      category: r.category,
      status: r.status,
      latitude: r.latitude!,
      longitude: r.longitude!,
    }));

  let wardCounts: Record<
    string,
    { unresolvedCount: number; totalCount: number }
  > = {};
  try {
    const fs = await import("fs");
    const path = await import("path");
    const geoRaw = fs.readFileSync(
      path.join(process.cwd(), "public", "data", "ghmc-wards.geojson"),
      "utf-8",
    );
    const counts = computeWardCounts(JSON.parse(geoRaw), allReports as any);
    wardCounts = Object.fromEntries(
      counts.map((c: any) => [
        c.wardName,
        { unresolvedCount: c.unresolvedCount, totalCount: c.totalCount },
      ]),
    );
  } catch {
    wardCounts = {};
  }

  const feedWhere: Record<string, unknown> = {};
  if (feedCategory) feedWhere.category = feedCategory;
  if (feedSort === "oldest-unresolved") {
    feedWhere.status = {
      in: [
        "REPORTED",
        "ASSIGNED",
        "IN_PROGRESS",
        "RESOLVED_PENDING_VERIFICATION",
        "REOPENED",
      ],
    };
  }
  if (feedStatus === "open")
    feedWhere.status = { in: ["REPORTED", "ASSIGNED"] };
  else if (feedStatus === "in_progress") feedWhere.status = "IN_PROGRESS";
  else if (feedStatus === "resolved")
    feedWhere.status = {
      in: ["CONFIRMED_FIXED", "RESOLVED_PENDING_VERIFICATION"],
    };
  else if (feedStatus === "reopened") feedWhere.status = "REOPENED";

  const feedOrderBy =
    feedSort === "upvoted"
      ? [{ upvoteCount: "desc" as const }, { createdAt: "desc" as const }]
      : feedSort === "oldest-unresolved"
        ? { createdAt: "asc" as const }
        : { createdAt: "desc" as const };

  const [feedReports, feedTotal] = await Promise.all([
    prisma.report.findMany({
      where: feedWhere,
      orderBy: feedOrderBy,
      skip: (feedPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        images: { where: { isMain: true }, take: 1 },
        _count: { select: { comments: true } },
      },
    }),
    prisma.report.count({ where: feedWhere }),
  ]);

  const upvotedIds = userId
    ? (
        await prisma.upvote.findMany({
          where: { userId, issueId: { in: feedReports.map((r: any) => r.id) } },
          select: { issueId: true },
        })
      ).map((u: any) => u.issueId)
    : [];

  const feedMapReports = await prisma.report.findMany({
    where: { latitude: { not: null }, longitude: { not: null }, ...feedWhere },
    select: {
      id: true,
      title: true,
      areaName: true,
      category: true,
      latitude: true,
      longitude: true,
    },
  });
  const feedMapReportsClean = feedMapReports
    .filter((r: any) => r.latitude !== null && r.longitude !== null)
    .map((r: any) => ({
      id: r.id,
      title: r.title,
      areaName: r.areaName,
      category: r.category,
      latitude: r.latitude as number,
      longitude: r.longitude as number,
    }));

  const feedTotalPages = Math.ceil(feedTotal / PAGE_SIZE);

  const mlas = await getMlaStatsFromReports();
  const byConstituency = Object.fromEntries(
    mlas.map((m) => [m.constituency, m]),
  );

  const mla1Data = AREA_TO_MLA.find((a) => a.area === area1);
  const mla2Data = AREA_TO_MLA.find((a) => a.area === area2);
  const mla1 = mla1Data ? byConstituency[mla1Data.constituency] : null;
  const mla2 = mla2Data ? byConstituency[mla2Data.constituency] : null;

  const [compareReports1, compareReports2] = await Promise.all([
    mla1Data
      ? prisma.report.findMany({
          where: { constituencyName: mla1Data.constituency },
          select: {
            id: true,
            latitude: true,
            longitude: true,
            status: true,
            title: true,
          },
        })
      : [],
    mla2Data
      ? prisma.report.findMany({
          where: { constituencyName: mla2Data.constituency },
          select: {
            id: true,
            latitude: true,
            longitude: true,
            status: true,
            title: true,
          },
        })
      : [],
  ]);

  const toMapReports = (reports: any[]) =>
    reports
      .filter((r) => r.latitude != null && r.longitude != null)
      .map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        latitude: r.latitude!,
        longitude: r.longitude!,
      }));

  const compareMapReports1 = toMapReports(compareReports1);
  const compareMapReports2 = toMapReports(compareReports2);
  const r1 = mla1?.resolutionRate ?? 0;
  const r2 = mla2?.resolutionRate ?? 0;
  const winner = r1 > r2 ? 1 : r2 > r1 ? 2 : 0;

  const statCards = [
    {
      id: 1,
      label: "Total Reports",
      value: totalReports.toLocaleString(),
      icon: FileText,
      color: "bg-green-600",
      trend: "+12%",
      desc: "Active civic requests",
    },
    {
      id: 2,
      label: "Resolved",
      value: resolvedThisMonth.toLocaleString(),
      icon: CheckCircle2,
      color: "bg-green-600",
      trend: "+8%",
      desc: "Completed this month",
    },
    {
      id: 3,
      label: "Avg Resolution",
      value:
        avgResolutionDays != null ? `${avgResolutionDays.toFixed(1)}d` : "-",
      icon: Clock,
      color: "bg-amber-500",
      trend: "Days avg",
      desc: "Time to resolve issues",
    },
    {
      id: 4,
      label: "MLAs Tracked",
      value: mlaCount.toLocaleString(),
      icon: MapPin,
      color: "bg-gray-800",
      trend: `${userCount} citizens`,
      desc: "Active constituencies",
    },
  ];

  const feedParams = (overrides: Record<string, string>) =>
    new URLSearchParams({
      ...(feedSort && { sort: feedSort }),
      ...(feedCategory && { category: feedCategory }),
      ...(feedStatus && { status: feedStatus }),
      ...(params.ward1 && { ward1: params.ward1 }),
      ...(params.ward2 && { ward2: params.ward2 }),
      ...overrides,
    }).toString();

  return (
    <div className="mx-auto w-full max-w-[1600px] overflow-x-hidden px-4 py-6 text-[var(--text-primary)] sm:px-6 lg:px-8">
      {/* Dashboard statistics */}
      <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          const accent =
            stat.id === 3
              ? {
                  icon: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
                  trend:
                    "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
                }
              : stat.id === 4
                ? {
                    icon: "bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300",
                    trend:
                      "bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300",
                  }
                : {
                    icon: "bg-primary/10 text-primary",
                    trend:
                      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
                  };

          return (
            <article
              key={stat.id}
              className="group relative min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="pointer-events-none absolute -right-5 -top-5 opacity-[0.035] transition-transform duration-300 group-hover:scale-110">
                <Icon size={112} />
              </div>
              <div className="relative z-10">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent.icon}`}
                  >
                    <Icon size={21} strokeWidth={2} />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${accent.trend}`}
                  >
                    {stat.trend}
                  </span>
                </div>
                <p className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {stat.value}
                </p>
                <h3 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                  {stat.label}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {stat.desc}
                </p>
              </div>
            </article>
          );
        })}
      </section>

      <div className="space-y-8">
        {/* Issue map */}
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
          <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4 lg:px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MapIcon size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Issue Map
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Geographic distribution of civic reports
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Live data
            </div>
          </div>
          <div className="h-[min(55vh,400px)] lg:h-[650px]">
            <DashboardMapWrapper reports={mapReports} wardCounts={wardCounts} />
          </div>
        </section>

        {/* Resolution trends */}
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
          <div className="flex items-center gap-4 border-b border-[var(--border)] px-5 py-4 lg:px-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <TrendingUp size={22} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Resolution Trends
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Performance and outcomes over time
              </p>
            </div>
          </div>
          <div className="p-4 sm:p-6 lg:p-8">
            <DashboardCharts />
          </div>
        </section>

        {/* Authority assigned issues */}
        {user?.role === "AUTHORITY" && (
          <section className="overflow-hidden rounded-2xl border border-primary/20 bg-[var(--surface)] shadow-sm">
            <div className="border-b border-[var(--border)] bg-primary/[0.04] px-5 py-4 lg:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Your Assigned Issues
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Your oldest assigned reports, first
                  </p>
                </div>
                <span className="ml-auto rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">
                  {authorityReports.length} assigned
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 lg:grid-cols-3 lg:p-6">
              {authorityReports.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  No issues assigned to you.
                </p>
              ) : (
                authorityReports.slice(0, 6).map((r: any) => {
                  const sc = STATUS_CONFIG[r.status] ?? { label: r.status };
                  const statusStyle = getStatusStyle(r.status as any);
                  return (
                    <Link
                      key={r.id}
                      href={`/reports/${r.id}`}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 no-underline transition hover:border-primary/40 hover:bg-[var(--surface-hover)]"
                    >
                      <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {r.title}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold"
                        style={statusStyle}
                      >
                        {sc.label}
                      </span>
                    </Link>
                  );
                })
              )}
            </div>
          </section>
        )}



        {/* Ward comparison */}
        <section className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GitCompare size={21} />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] lg:text-3xl">
                Ward Comparison
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Compare civic performance across two areas
              </p>
            </div>
          </div>

          {/* Ward selectors */}
          <form
            action="/dashboard"
            method="get"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6"
          >
            {feedCategory && (
              <input type="hidden" name="category" value={feedCategory} />
            )}
            {feedStatus && (
              <input type="hidden" name="status" value={feedStatus} />
            )}
            {feedSort !== "latest" && (
              <input type="hidden" name="sort" value={feedSort} />
            )}
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Select areas to compare
            </p>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
              <div className="min-w-0 flex-1">
                <label className="mb-2 block text-xs font-semibold text-[var(--text-body)]">
                  Area 1
                </label>
                <select
                  name="ward1"
                  defaultValue={area1}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  {uniqueAreas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex h-11 items-center justify-center text-[var(--text-muted)]">
                <ArrowLeftRight size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <label className="mb-2 block text-xs font-semibold text-[var(--text-body)]">
                  Area 2
                </label>
                <select
                  name="ward2"
                  defaultValue={area2}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  {uniqueAreas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90"
              >
                <GitCompare size={16} /> Compare areas
              </button>
            </div>
          </form>

          {/* Comparison cards */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {(
              [
                {
                  area: area1,
                  mlaData: mla1Data,
                  mla: mla1,
                  mapReports: compareMapReports1,
                  side: 1,
                },
                {
                  area: area2,
                  mlaData: mla2Data,
                  mla: mla2,
                  mapReports: compareMapReports2,
                  side: 2,
                },
              ] as const
            ).map(({ area, mlaData, mla, mapReports, side }) => {
              const isWinner = winner === side;
              const accent =
                side === 1
                  ? "text-primary bg-primary/5 border-primary/15"
                  : "text-teal-700 bg-teal-50 border-teal-100 dark:text-teal-300 dark:bg-teal-500/10 dark:border-teal-500/20";
              const barColor = side === 1 ? "bg-primary" : "bg-teal-600";

              return (
                <article
                  key={side}
                  className={`relative overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-sm ${isWinner ? "border-primary/50 ring-2 ring-primary/15" : "border-[var(--border)]"}`}
                >
                  {isWinner && (
                    <div className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">
                      <Trophy size={12} /> Leading
                    </div>
                  )}
                  <div
                    className="relative overflow-hidden px-6 py-6"
                    style={{
                      background:
                        side === 1
                          ? "linear-gradient(135deg, #4f46e5, #312e81)"
                          : "linear-gradient(135deg, #0d9488, #134e4a)",
                    }}
                  >
                    <div className="pointer-events-none absolute -bottom-10 -right-8 opacity-10">
                      <GitCompare size={140} color="white" />
                    </div>
                    <div className="relative z-10">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
                        Area {side}
                      </p>
                      <h3 className="text-xl font-bold tracking-tight text-white">
                        {area}
                      </h3>
                      <p className="mt-2 text-sm text-white/80">
                        MLA:{" "}
                        <span className="font-semibold text-white">
                          {mlaData?.mla_name ?? "-"}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="p-5 lg:p-6">
                    <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
                      {[
                        {
                          label: "Total Issues",
                          value: mla?.totalIssues ?? 0,
                          icon: AlertTriangle,
                        },
                        {
                          label: "Resolved",
                          value: mla
                            ? `${mla.resolutionRate.toFixed(0)}%`
                            : "-",
                          icon: CheckCircle2,
                        },
                        {
                          label: "Avg. Days",
                          value:
                            mla?.avgResolutionDays != null
                              ? `${mla.avgResolutionDays.toFixed(1)}d`
                              : "-",
                          icon: Clock,
                        },
                      ].map(({ label, value, icon: Icon }) => (
                        <div
                          key={label}
                          className={`rounded-xl border p-3 text-center sm:p-4 ${accent}`}
                        >
                          <Icon size={16} className="mx-auto mb-2 opacity-70" />
                          <div className="text-lg font-bold">{value}</div>
                          <div className="mt-1 text-[9px] font-semibold uppercase tracking-wider opacity-70">
                            {label}
                          </div>
                        </div>
                      ))}
                    </div>

                    {mla && (
                      <div className="mb-6">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            Resolution rate
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isWinner ? (
                              <TrendingUp
                                size={14}
                                className="text-emerald-600"
                              />
                            ) : (
                              <TrendingDown
                                size={14}
                                className="text-[var(--text-muted)]"
                              />
                            )}
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {mla.resolutionRate.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-tint)]">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${mla.resolutionRate}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Issue map
                        </p>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {mapReports.length} geo-tagged issues
                        </span>
                      </div>
                      <div
                        className="overflow-hidden rounded-xl border border-[var(--border)]"
                        style={{ height: 190 }}
                      >
                        <CompareMapWrapper reports={mapReports} />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        {/* Citizen Rewards & Reputation */}
{user?.role === "CITIZEN" && (
  <div className="mb-8">
    <CitizenRewards />
  </div>
)}
      </div>
    </div>
  );
}
