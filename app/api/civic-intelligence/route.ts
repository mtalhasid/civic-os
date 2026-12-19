
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clustersDbscan, featureCollection, point } from "@turf/turf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLUSTER_RADIUS_KM = 0.5;
const MIN_CLUSTER_POINTS = 2;

const CLOSED_STATUSES = ["CONFIRMED_FIXED", "REJECTED"];

type ReportRecord = {
  id: string;
  title: string;
  category: string;
  status: string;
  areaName: string | null;
  latitude: number | null;
  longitude: number | null;
  severity: string | null;
  wardId: string | null;
  createdAt: Date;
  ward: { name: string } | null;
};

function isValidCoordinate(latitude: number | null, longitude: number | null) {
  return (
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function getDominantCategory(reports: ReportRecord[]) {
  const counts = new Map<string, number>();

  for (const report of reports) {
    counts.set(report.category, (counts.get(report.category) ?? 0) + 1);
  }

  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "OTHER";
}

function getSeverityCounts(reports: ReportRecord[]) {
  return {
    critical: reports.filter((r) => r.severity === "CRITICAL").length,
    high: reports.filter((r) => r.severity === "HIGH").length,
    medium: reports.filter((r) => r.severity === "MEDIUM").length,
    low: reports.filter((r) => r.severity === "LOW").length,
  };
}

export async function GET() {
  try {
    const reports = (await prisma.report.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        category: true,
        status: true,
        areaName: true,
        latitude: true,
        longitude: true,
        severity: true,
        wardId: true,
        createdAt: true,
        ward: {
          select: {
            name: true,
          },
        },
      },
    })) as ReportRecord[];

    const mappedReports = reports.filter((report) =>
      isValidCoordinate(report.latitude, report.longitude)
    );

    const features = featureCollection(
      mappedReports.map((report) =>
        point(
          [report.longitude!, report.latitude!],
          { reportId: report.id }
        )
      )
    );

    const clustered = clustersDbscan(features, CLUSTER_RADIUS_KM, {
      units: "kilometers",
      minPoints: MIN_CLUSTER_POINTS,
    });

    const clusterGroups = new Map<string, ReportRecord[]>();

    clustered.features.forEach((feature, index) => {
      const clusterId = feature.properties?.cluster;

      if (clusterId === undefined || clusterId === null) return;

      const key = String(clusterId);
      const group = clusterGroups.get(key) ?? [];
      group.push(mappedReports[index]);
      clusterGroups.set(key, group);
    });

    const hotspots = [...clusterGroups.entries()]
      .map(([clusterId, clusterReports]) => {
        const latitude =
          clusterReports.reduce((sum, r) => sum + r.latitude!, 0) /
          clusterReports.length;

        const longitude =
          clusterReports.reduce((sum, r) => sum + r.longitude!, 0) /
          clusterReports.length;

        const activeReports = clusterReports.filter(
          (r) => !CLOSED_STATUSES.includes(r.status)
        );

        const severityCounts = getSeverityCounts(clusterReports);

        const areas = [
          ...new Set(
            clusterReports
              .map((r) => r.ward?.name || r.areaName)
              .filter((value): value is string => Boolean(value))
          ),
        ];

        return {
          id: clusterId,
          latitude,
          longitude,
          totalReports: clusterReports.length,
          activeReports: activeReports.length,
          resolvedReports: clusterReports.filter(
            (r) => r.status === "CONFIRMED_FIXED"
          ).length,
          criticalReports: severityCounts.critical,
          highReports: severityCounts.high,
          severityCounts,
          dominantCategory: getDominantCategory(clusterReports),
          areas,
          reports: clusterReports.map((r) => ({
            id: r.id,
            title: r.title,
            category: r.category,
            status: r.status,
            severity: r.severity,
            areaName: r.areaName,
            wardName: r.ward?.name ?? null,
            latitude: r.latitude,
            longitude: r.longitude,
            createdAt: r.createdAt,
          })),
        };
      })
      .sort((a, b) => b.totalReports - a.totalReports);

    const categoryBreakdown = Object.entries(
      mappedReports.reduce<Record<string, number>>((acc, report) => {
        acc[report.category] = (acc[report.category] ?? 0) + 1;
        return acc;
      }, {})
    )
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const activeReports = mappedReports.filter(
      (r) => !CLOSED_STATUSES.includes(r.status)
    );

    const severityCounts = getSeverityCounts(mappedReports);

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      radiusMeters: CLUSTER_RADIUS_KM * 1000,
      minClusterPoints: MIN_CLUSTER_POINTS,
      summary: {
        totalReports: reports.length,
        mappedReports: mappedReports.length,
        unmappedReports: reports.length - mappedReports.length,
        hotspotCount: hotspots.length,
        activeReports: activeReports.length,
        resolvedReports: mappedReports.filter(
          (r) => r.status === "CONFIRMED_FIXED"
        ).length,
        criticalReports: severityCounts.critical,
        highReports: severityCounts.high,
        severityCounts,
      },
      categoryBreakdown,
      hotspots,
      reports: mappedReports.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        status: r.status,
        severity: r.severity,
        areaName: r.areaName,
        wardName: r.ward?.name ?? null,
        latitude: r.latitude,
        longitude: r.longitude,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    console.error("[CIVIC_INTELLIGENCE_GET]", error);

    return NextResponse.json(
      { error: "Unable to generate civic hotspot intelligence." },
      { status: 500 }
    );
  }
}
