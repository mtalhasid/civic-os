import { prisma } from "@/server/db/prisma";
import type { Prisma } from "@prisma/client";
import { getCitizenRewards } from "@/server/services/rewards";
import { getCivicIntelligence } from "@/server/services/civicIntelligence";
import {
  getOverviewStats,
  getDepartmentStats,
  getMlaResponsiveness,
  MIN_SAMPLE,
} from "@/server/stats/leaderboard";

const UNRESOLVED_STATUSES = [
  "REPORTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
  "RESOLVED_PENDING_VERIFICATION",
] as const;

export async function getAssistantPersonalReports(input: {
  userId: string;
  role: string;
  authorityBody?: string | null;
  mlaId?: string | null;
}) {
  let where: Prisma.ReportWhereInput;

  if (input.role === "CITIZEN") {
    where = { createdById: input.userId };
  } else if (input.role === "AUTHORITY") {
    if (input.authorityBody === "MLA") {
      if (!input.mlaId) return [];
      where = { assignedMlaId: input.mlaId };
    } else {
      where = { assignedAuthorityId: input.userId };
    }
  } else {
    return [];
  }

  return prisma.report.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 8,
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      areaName: true,
      mlaName: true,
      constituencyName: true,
      escalated: true,
      rejectionReason: true,
      dueAt: true,
      escalatedAt: true,
      createdAt: true,
      updatedAt: true,
      timeline: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          action: true,
          note: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function listAssistantMlas() {
  return prisma.mla.findMany({
    orderBy: { constituency: "asc" },
    select: {
      name: true,
      party: true,
      constituency: true,
      ward: {
        select: {
          name: true,
          zone: true,
        },
      },
    },
  });
}

export async function getAssistantRewards(userId: string) {
  return getCitizenRewards(userId);
}

export async function getAssistantDashboardStats() {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    totalReports,
    resolvedThisMonth,
    totalResolved,
    totalEscalated,
    statusGroups,
    categoryGroups,
    confirmedReports,
    unresolvedReports,
  ] = await Promise.all([
    prisma.report.count(),

    prisma.report.count({
      where: {
        status: "CONFIRMED_FIXED",
        updatedAt: { gte: monthStart },
      },
    }),

    prisma.report.count({
      where: { status: "CONFIRMED_FIXED" },
    }),

    prisma.report.count({
      where: { escalated: true },
    }),

    prisma.report.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),

    prisma.report.groupBy({
      by: ["category"],
      _count: { _all: true },
      orderBy: { _count: { category: "desc" } },
      take: 10,
    }),

    prisma.report.findMany({
      where: { status: "CONFIRMED_FIXED" },
      select: {
        createdAt: true,
        updatedAt: true,
      },
    }),

    prisma.report.count({
      where: {
        status: { in: [...UNRESOLVED_STATUSES] },
      },
    }),
  ]);

  const averageResolutionDays =
    confirmedReports.length > 0
      ? confirmedReports.reduce((sum, report) => {
          return (
            sum +
            (report.updatedAt.getTime() - report.createdAt.getTime()) /
              86_400_000
          );
        }, 0) / confirmedReports.length
      : null;

  return {
    generatedAt: new Date().toISOString(),
    totalReports,
    totalResolved,
    resolvedThisMonth,
    unresolvedReports,
    totalEscalated,
    averageResolutionDays:
      averageResolutionDays === null
        ? null
        : Number(averageResolutionDays.toFixed(1)),
    statusBreakdown: statusGroups.map((item) => ({
      status: item.status,
      count: item._count._all,
    })),
    categoryBreakdown: categoryGroups.map((item) => ({
      category: item.category,
      count: item._count._all,
    })),
  };
}

export async function getAssistantCommunityInsights() {
  const result = await getCivicIntelligence();

  return {
    generatedAt: result.generatedAt,
    clustering: {
      radiusMeters: result.radiusMeters,
      minimumReportsPerHotspot: result.minClusterPoints,
    },
    summary: result.summary,
    hotspots: result.hotspots.slice(0, 15).map((hotspot) => ({
      areas: hotspot.areas,
      totalReports: hotspot.totalReports,
      activeReports: hotspot.activeReports,
      resolvedReports: hotspot.resolvedReports,
      criticalReports: hotspot.criticalReports,
      highReports: hotspot.highReports,
      dominantCategory: hotspot.dominantCategory,
      severityCounts: hotspot.severityCounts,
    })),
  };
}

export async function getAssistantLeaderboard() {
  const [overview, departments, mlas] = await Promise.all([
    getOverviewStats(),
    getDepartmentStats(),
    getMlaResponsiveness(),
  ]);

  const rankedMlas = mlas
    .filter((mla) => mla.ranked)
    .sort(
      (a, b) =>
        b.ackRate - a.ackRate ||
        (a.medianAckHours ?? Number.POSITIVE_INFINITY) -
          (b.medianAckHours ?? Number.POSITIVE_INFINITY),
    )
    .slice(0, 10)
    .map((mla) => ({
      name: mla.name,
      constituency: mla.constituency,
      escalated: mla.escalated,
      acknowledged: mla.acknowledged,
      acknowledgementRate: Number(mla.ackRate.toFixed(1)),
      medianAcknowledgementHours:
        mla.medianAckHours === null
          ? null
          : Number(mla.medianAckHours.toFixed(1)),
      followUps: mla.followUps,
      noResponse: mla.noResponse,
      ranked: mla.ranked,
    }));

  const departmentPerformance = departments
    .filter((department) => department.total > 0)
    .slice(0, 10)
    .map((department) => ({
      name: department.name,
      totalReports: department.total,
      resolvedReports: department.resolved,
      openReports: department.open,
      overdueReports: department.overdue,
      reopenedReports: department.reopened,
      resolutionRate: Number(department.resolutionRate.toFixed(1)),
      averageResolutionDays:
        department.avgDaysToResolve === null
          ? null
          : Number(department.avgDaysToResolve.toFixed(1)),
    }));

  return {
    generatedAt: new Date().toISOString(),
    minimumEscalationsForMlaRanking: MIN_SAMPLE,
    overview,
    departmentPerformance,
    rankedMlas,
  };
}