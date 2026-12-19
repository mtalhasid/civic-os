
"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Flame,
  MapPin,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

const NearbyCommunityExplorer = dynamic(
  () => import("./NearbyCommunityExplorer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[300px] items-center justify-center rounded-2xl border border-gray-100 bg-white text-sm text-gray-500 dark:border-gray-700 dark:bg-[#111c31] dark:text-gray-300">
        Loading Nearby Community Explorer...
      </div>
    ),
  }
);

const CivicHotspotMap = dynamic(
  () => import("./CivicHotspotMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[450px] items-center justify-center rounded-2xl border border-gray-100 bg-white text-sm text-gray-500 dark:border-gray-700 dark:bg-[#111c31] dark:text-gray-300">
        Loading geographic intelligence map...
      </div>
    ),
  }
);

type CivicReport = {
  id: string;
  title: string;
  category: string;
  status: string;
  severity: string | null;
  areaName: string | null;
  wardName: string | null;
  latitude: number;
  longitude: number;
  createdAt: string;
};

type Hotspot = {
  id: string;
  latitude: number;
  longitude: number;
  totalReports: number;
  activeReports: number;
  resolvedReports: number;
  criticalReports: number;
  highReports: number;
  dominantCategory: string;
  areas: string[];
  reports: CivicReport[];
};

type IntelligenceData = {
  generatedAt: string;
  radiusMeters: number;
  summary: {
    totalReports: number;
    mappedReports: number;
    unmappedReports: number;
    hotspotCount: number;
    activeReports: number;
    resolvedReports: number;
    criticalReports: number;
    highReports: number;
  };
  categoryBreakdown: { category: string; count: number }[];
  hotspots: Hotspot[];
  reports: CivicReport[];
};

const formatCategory = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const formatStatus = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

function StatCard({
  label,
  value,
  description,
  icon: Icon,
}: {
  label: string;
  value: number;
  description: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-[#111c31]">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500 dark:text-gray-300">
          {label}
        </p>
        <div className="rounded-xl bg-green-50 p-2.5 text-green-600 dark:bg-green-900/40 dark:text-green-400">
          <Icon size={19} />
        </div>
      </div>

      <p className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
        {value.toLocaleString()}
      </p>

      <p className="mt-1 text-xs text-gray-400 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}

export default function CivicIntelligenceClient() {
  const [data, setData] = useState<IntelligenceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedHotspot, setSelectedHotspot] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/civic-intelligence", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Could not load civic intelligence data.");
      }

      const result: IntelligenceData = await response.json();

      setData(result);
      setSelectedHotspot(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filteredHotspots = useMemo(() => {
    if (!data) return [];

    return data.hotspots.filter(
      (hotspot) =>
        categoryFilter === "ALL" ||
        hotspot.dominantCategory === categoryFilter
    );
  }, [data, categoryFilter]);

  const filteredReports = useMemo(() => {
    if (!data) return [];

    return data.reports.filter(
      (report) =>
        categoryFilter === "ALL" ||
        report.category === categoryFilter
    );
  }, [data, categoryFilter]);

  const activeHotspot =
    filteredHotspots.find((h) => h.id === selectedHotspot) ?? null;

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-gray-100 bg-white dark:border-gray-700 dark:bg-[#111c31]">
        <div className="text-center">
          <RefreshCw
            className="mx-auto mb-3 animate-spin text-green-600"
            size={28}
          />
          <p className="text-sm font-medium text-gray-600 dark:text-gray-200">
            Analysing civic complaint clusters...
          </p>
          <p className="mt-1 text-xs text-gray-400 dark:text-gray-400">
            Processing geotagged reports
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-100 bg-white p-8 text-center dark:border-red-900/50 dark:bg-[#111c31]">
        <AlertTriangle
          className="mx-auto mb-3 text-red-500"
          size={30}
        />
        <p className="font-semibold text-gray-800 dark:text-white">
          Unable to load intelligence
        </p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
          {error}
        </p>
        <button
          onClick={() => void loadData()}
          className="mt-5 rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <NearbyCommunityExplorer />

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Geotagged Reports"
          value={data.summary.mappedReports}
          description={`${data.summary.unmappedReports} reports without coordinates`}
          icon={MapPin}
        />

        <StatCard
          label="Detected Hotspots"
          value={data.summary.hotspotCount}
          description={`Reports clustered within ${data.radiusMeters} metres`}
          icon={Flame}
        />

        <StatCard
          label="Active Issues"
          value={data.summary.activeReports}
          description="Not resolved or rejected"
          icon={Activity}
        />

        <StatCard
          label="Critical Reports"
          value={data.summary.criticalReports}
          description={`${data.summary.highReports} additional high-severity reports`}
          icon={AlertTriangle}
        />
      </div>

      {/* Hotspot Analysis Header and Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-[#111c31] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Hotspot analysis
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-300">
            Geographic clusters based on actual citizen reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setSelectedHotspot(null);
            }}
            className="min-w-40 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-green-500 dark:border-gray-600 dark:bg-[#1e293b] dark:text-white"
          >
            <option value="ALL">All categories</option>
            {data.categoryBreakdown.map((item) => (
              <option key={item.category} value={item.category}>
                {formatCategory(item.category)}
              </option>
            ))}
          </select>

          <button
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Civic Density Map */}
      <CivicHotspotMap
        reports={filteredReports}
        hotspots={filteredHotspots}
        selectedHotspot={selectedHotspot}
        onSelectHotspot={setSelectedHotspot}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* Hotspot Overview */}
        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-[#111c31]">
          <div className="flex items-center justify-between border-b border-gray-100 p-5 dark:border-gray-700">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Hotspot overview
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-300">
                {filteredHotspots.length} clusters match your filter
              </p>
            </div>

            <Crosshair className="text-green-600" size={20} />
          </div>

          <div className="space-y-3 p-4">
            {filteredHotspots.length === 0 ? (
              <div className="py-12 text-center">
                <MapPin
                  className="mx-auto mb-3 text-gray-300 dark:text-gray-500"
                  size={32}
                />
                <p className="font-medium text-gray-700 dark:text-gray-200">
                  No hotspots found
                </p>
                <p className="mt-1 text-sm text-gray-400 dark:text-gray-400">
                  There are no clusters matching this category.
                </p>
              </div>
            ) : (
              filteredHotspots.map((hotspot, index) => (
                <button
                  key={hotspot.id}
                  onClick={() =>
                    setSelectedHotspot(
                      selectedHotspot === hotspot.id ? null : hotspot.id
                    )
                  }
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    selectedHotspot === hotspot.id
                      ? "border-green-400 bg-green-50/60 dark:border-green-500 dark:bg-green-950/40"
                      : "border-gray-100 hover:border-green-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:border-green-700 dark:hover:bg-gray-800"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-green-100 text-sm font-bold text-green-700 dark:bg-green-900/60 dark:text-green-300">
                        {index + 1}
                      </div>

                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {hotspot.areas[0] || "Unspecified area"}
                        </p>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-300">
                          {formatCategory(hotspot.dominantCategory)}
                        </p>
                      </div>
                    </div>

                    <span className="rounded-lg bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 dark:bg-green-900/40 dark:text-green-300">
                      {hotspot.totalReports} reports
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-lg font-bold text-gray-900 dark:text-white">
                        {hotspot.activeReports}
                      </p>
                      <p className="text-[11px] text-gray-400 dark:text-gray-400">
                        Active
                      </p>
                    </div>

                    <div>
                      <p className="text-lg font-bold text-red-600 dark:text-red-400">
                        {hotspot.criticalReports}
                      </p>
                      <p className="text-[11px] text-gray-400 dark:text-gray-400">
                        Critical
                      </p>
                    </div>

                    <div>
                      <p className="text-lg font-bold text-green-600 dark:text-green-400">
                        {hotspot.resolvedReports}
                      </p>
                      <p className="text-[11px] text-gray-400 dark:text-gray-400">
                        Resolved
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Category Distribution and Selected Hotspot */}
        <section className="space-y-6">
          {/* Category Distribution */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-[#111c31]">
            <div className="mb-5 flex items-center gap-2">
              <TrendingUp className="text-green-600" size={19} />
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Category distribution
              </h3>
            </div>

            <div className="space-y-4">
              {data.categoryBreakdown.length === 0 ? (
                <p className="text-sm text-gray-400 dark:text-gray-400">
                  No geotagged reports yet.
                </p>
              ) : (
                data.categoryBreakdown.map((item) => {
                  const percentage =
                    data.summary.mappedReports > 0
                      ? (item.count / data.summary.mappedReports) * 100
                      : 0;

                  return (
                    <div key={item.category}>
                      <div className="mb-1.5 flex justify-between gap-2 text-xs">
                        <span className="font-medium text-gray-600 dark:text-gray-200">
                          {formatCategory(item.category)}
                        </span>

                        <span className="font-semibold text-gray-800 dark:text-white">
                          {item.count}
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                        <div
                          className="h-full rounded-full bg-green-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Hotspot */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-[#111c31]">
            <div className="mb-4 flex items-center gap-2">
              <CheckCircle2 className="text-green-600" size={19} />
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Selected hotspot
              </h3>
            </div>

            {activeHotspot ? (
              <>
                <p className="text-lg font-bold text-gray-900 dark:text-white">
                  {activeHotspot.areas.join(", ") || "Unspecified area"}
                </p>

                <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                  {formatCategory(activeHotspot.dominantCategory)}
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-gray-100 px-2.5 py-1.5 text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {activeHotspot.totalReports} reports
                  </span>

                  <span className="rounded-lg bg-orange-50 px-2.5 py-1.5 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300">
                    {activeHotspot.activeReports} active
                  </span>

                  <span className="rounded-lg bg-red-50 px-2.5 py-1.5 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                    {activeHotspot.criticalReports} critical
                  </span>
                </div>

                <div className="mt-4 space-y-2">
                  {activeHotspot.reports.map((report) => (
                    <div
                      key={report.id}
                      className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800"
                    >
                      <p className="text-sm font-medium text-gray-800 dark:text-white">
                        {report.title}
                      </p>

                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-300">
                        {formatStatus(report.status)}
                        {report.severity
                          ? ` · ${formatCategory(report.severity)} severity`
                          : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm leading-6 text-gray-500 dark:text-gray-300">
                Select a hotspot on the map or in the hotspot overview to
                inspect its location, complaint concentration, severity,
                and individual reports.
              </p>
            )}
          </div>
        </section>
      </div>

      <p className="text-right text-xs text-gray-400 dark:text-gray-400">
        Analysis generated {new Date(data.generatedAt).toLocaleString()}
      </p>
    </div>
  );
}
