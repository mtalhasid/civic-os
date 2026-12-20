
"use client";

import { useState, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Route,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Clock,
  Ruler,
  Loader2,
  ChevronRight,
  ChevronDown,
  TrendingUp,
  Lightbulb,
  ShieldCheck,
  Zap,
  Navigation,
  Activity,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const SmartRouteMap = dynamic(() => import("./SmartRouteMap"), {
  ssr: false,
});

interface Report {
  id: string;
  title: string;
  category: string;
  status: string;
  areaName: string;
  latitude: number | null;
  longitude: number | null;
}

interface FlaggedComplaint {
  id: string;
  title: string;
  category: string;
  status: string;
  areaName: string;
  lat: number;
  lng: number;
  distanceFromRoute: number;
}

interface RouteResult {
  routeId: string;
  source: string;
  destination: string;
  routePoints: [number, number][];
  totalDistance: number;
  totalDuration: number;
  sourceCoords: { lat: number; lng: number };
  destCoords: { lat: number; lng: number };
  flaggedComplaints: FlaggedComplaint[];
  summary: string;
}

type RouteOption = RouteResult;

type Step = "routing" | "analyzing" | "summarizing";

const STEP_LABELS: Record<Step, string> = {
  routing: "Calculating alternative routes...",
  analyzing: "Cross-checking civic complaints...",
  summarizing: "Generating safety summaries...",
};

const PROCESS_STEPS: Step[] = [
  "routing",
  "analyzing",
  "summarizing",
];

const QUICK_ROUTES = [
  { s: "Tolichowki", d: "Banjara Hills" },
  { s: "Kukatpally", d: "Secunderabad" },
  { s: "Mehdipatnam", d: "Jubilee Hills" },
];

export default function SmartRouteClient() {
  const [sourceInput, setSourceInput] = useState("");
  const [destInput, setDestInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [routeOptions, setRouteOptions] = useState<RouteOption[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(
    null
  );
  const [allReports, setAllReports] = useState<Report[]>([]);
  const [expandedHazard, setExpandedHazard] = useState<string | null>(null);

  useEffect(() => {
    async function fetchReports() {
      try {
        const res = await fetch("/api/reports");
        const data = await res.json();

        if (res.ok) {
          setAllReports(data.reports || []);
        }
      } catch (err) {
        console.error("Failed to fetch reports for map pins", err);
      }
    }

    fetchReports();
  }, []);

  const analyze = useCallback(
    async (src?: string, dest?: string) => {
      const source = (src ?? sourceInput).trim();
      const destination = (dest ?? destInput).trim();

      if (!source || !destination) return;

      setLoading(true);
      setError(null);
      setResult(null);
      setRouteOptions([]);
      setSelectedRouteId(null);
      setExpandedHazard(null);

      try {
        // STEP 1: Calculate available routes.
        setActiveStep("routing");

        const routeRes = await fetch("/api/smart-route/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, destination }),
        });

        const routeData = await routeRes.json();

        if (!routeRes.ok) {
          throw new Error(
            routeData.error || "Unable to calculate route."
          );
        }

        // Backward compatibility with the original single-route API.
        const availableRoutes = routeData.routes?.length
          ? routeData.routes
          : [
              {
                id: "route-1",
                routePoints: routeData.routePoints,
                totalDistance: routeData.totalDistance,
                totalDuration: routeData.totalDuration,
              },
            ];

        if (!availableRoutes.length) {
          throw new Error("No routes were returned by the routing service.");
        }

        // STEP 2: Analyze civic complaints along every route.
        setActiveStep("analyzing");

        const analyzedRoutes = await Promise.all(
          availableRoutes.map(
            async (route: {
              id: string;
              routePoints: [number, number][];
              totalDistance: number;
              totalDuration: number;
            }) => {
              const analyzeRes = await fetch(
                "/api/smart-route/analyze",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    routePoints: route.routePoints,
                  }),
                }
              );

              const analyzeData = await analyzeRes.json();

              if (!analyzeRes.ok) {
                throw new Error(
                  analyzeData.error ||
                    `Unable to analyze ${route.id}.`
                );
              }

              return {
                ...route,
                flaggedComplaints:
                  analyzeData.flaggedComplaints || [],
              };
            }
          )
        );

        // STEP 3: Generate a summary for each route.
        setActiveStep("summarizing");

        const completedRoutes: RouteOption[] = await Promise.all(
          analyzedRoutes.map(async (route) => {
            const summaryRes = await fetch(
              "/api/smart-route/summarize",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  source,
                  destination,
                  flaggedComplaints: route.flaggedComplaints,
                  totalDistance: route.totalDistance,
                  totalDuration: route.totalDuration,
                }),
              }
            );

            const summaryData = await summaryRes.json();

            if (!summaryRes.ok) {
              throw new Error(
                summaryData.error ||
                  `Unable to summarize ${route.id}.`
              );
            }

            return {
              routeId: route.id,
              source,
              destination,
              routePoints: route.routePoints,
              totalDistance: route.totalDistance,
              totalDuration: route.totalDuration,
              sourceCoords: routeData.sourceCoords,
              destCoords: routeData.destCoords,
              flaggedComplaints: route.flaggedComplaints,
              summary:
                summaryData.summary ?? "Route analysis complete.",
            };
          })
        );

        if (!completedRoutes.length) {
          throw new Error("No route analysis results were generated.");
        }

        // Select the first route initially.
        const initialRoute = completedRoutes[0];

        setRouteOptions(completedRoutes);
        setSelectedRouteId(initialRoute.routeId);
        setResult(initialRoute);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again."
        );
      } finally {
        setLoading(false);
        setActiveStep(null);
      }
    },
    [sourceInput, destInput]
  );

  // Current selected route metrics.
  const distKm = result
    ? (result.totalDistance / 1000).toFixed(1)
    : null;

  const durationMin = result
    ? Math.round(result.totalDuration / 60)
    : null;

  const isAllClear = result
    ? result.flaggedComplaints.length === 0
    : false;

  // Fastest route based on OSRM's estimated driving duration.
  const fastestRoute =
    routeOptions.length > 0
      ? routeOptions.reduce((best, route) =>
          route.totalDuration < best.totalDuration ? route : best
        )
      : null;

  // Fewest reported issues, using travel time as a tie-breaker.
  const safestRoute =
    routeOptions.length > 0
      ? routeOptions.reduce((best, route) => {
          if (
            route.flaggedComplaints.length <
            best.flaggedComplaints.length
          ) {
            return route;
          }

          if (
            route.flaggedComplaints.length ===
              best.flaggedComplaints.length &&
            route.totalDuration < best.totalDuration
          ) {
            return route;
          }

          return best;
        })
      : null;

  // Alternatives with fewer reported issues than the selected route.
  const detourRoutes = result
    ? routeOptions
        .filter(
          (route) =>
            route.routeId !== result.routeId &&
            route.flaggedComplaints.length <
              result.flaggedComplaints.length
        )
        .sort(
          (a, b) =>
            a.flaggedComplaints.length -
              b.flaggedComplaints.length ||
            a.totalDuration - b.totalDuration
        )
    : [];

  // Count actual reported complaints by area.
  const issueCountsByArea = result
    ? result.flaggedComplaints.reduce<Record<string, number>>(
        (counts, complaint) => {
          const area = complaint.areaName || "Unknown area";
          counts[area] = (counts[area] || 0) + 1;
          return counts;
        },
        {}
      )
    : {};

  const riskChartData = result
    ? [
        { name: result.source, issues: 0 },
        ...Object.entries(issueCountsByArea).map(([name, issues]) => ({
          name,
          issues,
        })),
        { name: result.destination, issues: 0 },
      ]
    : [];

  const peakArea =
    riskChartData.length > 2
      ? riskChartData.reduce((max, area) =>
          area.issues > max.issues ? area : max
        )
      : null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 overflow-x-hidden pb-10 lg:space-y-8">
      
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-green-500/10 text-green-600 dark:text-green-400">
              <Route size={15} />
            </span>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-gray-600 dark:text-gray-300">
              Civic Intelligence
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-gray-950 dark:text-white sm:text-3xl">
            AI Smart Route
          </h1>

          <p className="mt-1 max-w-xl text-sm text-gray-600 dark:text-gray-300">
            Find your way through the city with intelligent route
            comparison, civic issue detection and smart detour
            recommendations.
          </p>
        </div>

        <div className="flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </span>
          Civic data enabled
        </div>
      </div>

      {/* Route input panel */}
      <section className="relative z-20 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border bg-muted/30 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Navigation size={19} />
            </div>

            <div>
              <h2 className="text-base font-bold text-foreground">
                Plan your journey
              </h2>
              <p className="text-xs text-muted-foreground">
                Enter two locations to begin your safety analysis.
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              analyze();
            }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Starting location */}
              <div className="space-y-2">
                <label
                  htmlFor="route-source"
                  className="text-xs font-semibold text-muted-foreground"
                >
                  Starting location
                </label>

                <div className="group relative">
                  <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-green-500 transition-colors">
                    <MapPin size={18} />
                  </div>

                  <input
                    id="route-source"
                    type="text"
                    value={sourceInput}
                    onChange={(e) => setSourceInput(e.target.value)}
                    placeholder="e.g. Tolichowki"
                    disabled={loading}
                    className="h-12 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground/60 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Destination */}
              <div className="space-y-2">
                <label
                  htmlFor="route-destination"
                  className="text-xs font-semibold text-muted-foreground"
                >
                  Destination
                </label>

                <div className="group relative">
                  <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-primary">
                    <MapPin size={18} />
                  </div>

                  <input
                    id="route-destination"
                    type="text"
                    value={destInput}
                    onChange={(e) => setDestInput(e.target.value)}
                    placeholder="e.g. Banjara Hills"
                    disabled={loading}
                    className="h-12 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground/60 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck size={15} className="text-green-500" />
                Routes are checked against reported civic issues.
              </p>

              <button
                type="submit"
                disabled={
                  loading ||
                  !sourceInput.trim() ||
                  !destInput.trim()
                }
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-sm transition-all hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {loading ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Sparkles size={17} />
                )}

                {loading ? "Analyzing route..." : "Analyze my route"}

                {!loading && <ArrowUpRight size={16} />}
              </button>
            </div>
          </form>

          {/* Quick routes */}
          <div className="mt-6 border-t border-border pt-5">
            <div className="mb-3 flex items-center gap-2">
              <Zap size={14} className="text-amber-500" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Suggested routes
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_ROUTES.map((ex) => (
                <button
                  key={`${ex.s}-${ex.d}`}
                  type="button"
                  onClick={() => {
                    setSourceInput(ex.s);
                    setDestInput(ex.d);
                    analyze(ex.s, ex.d);
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-muted-foreground transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary disabled:opacity-50"
                >
                  <span>{ex.s}</span>
                  <ChevronRight size={12} />
                  <span>{ex.d}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Loading progress */}
      {loading && activeStep && (
        <section className="relative z-10 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-7 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Loader2 size={23} className="animate-spin" />
            </div>

            <div>
              <p className="font-bold text-foreground">
                {STEP_LABELS[activeStep]}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Cross-referencing route and civic complaint data.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {PROCESS_STEPS.map((step, i) => {
              const currentIdx = PROCESS_STEPS.indexOf(activeStep);
              const isDone = i < currentIdx;
              const isActive = i === currentIdx;

              const labels = [
                "Route mapping",
                "Safety check",
                "AI summary",
              ];

              return (
                <div key={step} className="space-y-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDone
                          ? "w-full bg-green-500"
                          : isActive
                            ? "w-2/3 animate-pulse bg-primary"
                            : "w-0"
                      }`}
                    />
                  </div>

                  <p
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isDone || isActive
                        ? "text-primary"
                        : "text-muted-foreground"
                    }`}
                  >
                    {labels[i]}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Error */}
      {error && (
        <div className="relative z-10 flex items-start gap-4 rounded-2xl border border-destructive/20 bg-destructive/5 p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle size={20} />
          </div>

          <div>
            <p className="text-sm font-bold text-foreground">
              Analysis interrupted
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          </div>
        </div>
      )}

      {/* Analysis results */}
      {result && (
        <div className="relative z-10 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <Activity size={16} className="text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Analysis results
                </span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Your journey overview
              </h2>
            </div>

            <span className="w-fit rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground">
              Analysis complete
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Main results column */}
            <div className="space-y-5 lg:col-span-2">
              {/* Route overview */}
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">
                    Route overview
                  </h3>

                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Journey details
                  </span>
                </div>

                <div className="flex items-stretch gap-4">
                  <div className="flex w-4 shrink-0 flex-col items-center pt-1">
                    <div className="h-3 w-3 rounded-full bg-green-500 ring-4 ring-green-500/10" />
                    <div className="my-2 min-h-8 w-px flex-1 bg-border" />
                    <div className="h-3 w-3 rounded-full bg-primary ring-4 ring-primary/10" />
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-5">
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Starting point
                      </p>
                      <p className="break-words text-sm font-bold text-foreground">
                        {result.source}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Destination
                      </p>
                      <p className="break-words text-sm font-bold text-foreground">
                        {result.destination}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-start">
                    {isAllClear ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-green-500/20 bg-green-500/10 px-3 py-2 text-xs font-bold text-green-600 dark:text-green-400">
                        <CheckCircle2 size={14} />
                        All clear
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={14} />
                        {result.flaggedComplaints.length} hazard
                        {result.flaggedComplaints.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {/* Smart route comparison and detour recommendations */}
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <Route size={17} className="text-primary" />
                      <h3 className="text-sm font-bold text-foreground">
                        Smart route comparison
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Compare travel time, distance and reported civic issues.
                    </p>
                  </div>

                  <span className="w-fit rounded-full bg-primary/10 px-3 py-1.5 text-[10px] font-bold text-primary">
                    {routeOptions.length} route
                    {routeOptions.length === 1 ? "" : "s"} analyzed
                  </span>
                </div>

                <div className="space-y-3">
                  {routeOptions.map((route, index) => {
                    const isSelected =
                      selectedRouteId === route.routeId;
                    const isFastest =
                      fastestRoute?.routeId === route.routeId;
                    const isSafest =
                      safestRoute?.routeId === route.routeId;

                    return (
                      <button
                        key={route.routeId}
                        type="button"
                        onClick={() => {
                          setResult(route);
                          setSelectedRouteId(route.routeId);
                          setExpandedHazard(null);
                        }}
                        className={`w-full rounded-xl border p-4 text-left transition-all ${
                          isSelected
                            ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                            : "border-border bg-background hover:border-primary/40"
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-foreground">
                                Route {index + 1}
                              </span>

                              {isFastest && (
                                <span className="rounded-md bg-blue-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                  Fastest
                                </span>
                              )}

                              {isSafest && (
                                <span className="rounded-md bg-green-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400">
                                  Fewest issues
                                </span>
                              )}

                              {isSelected && (
                                <span className="rounded-md bg-primary/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">
                                  Selected
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1.5">
                                <Ruler size={13} />
                                {(route.totalDistance / 1000).toFixed(1)} km
                              </span>

                              <span className="flex items-center gap-1.5">
                                <Clock size={13} />
                                {Math.round(route.totalDuration / 60)} min
                              </span>

                              <span className="flex items-center gap-1.5">
                                <AlertTriangle size={13} />
                                {route.flaggedComplaints.length} reported issue
                                {route.flaggedComplaints.length === 1
                                  ? ""
                                  : "s"}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-foreground"
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <CheckCircle2 size={14} />
                                Selected
                              </>
                            ) : (
                              <>
                                Select route
                                <ChevronRight size={14} />
                              </>
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Smart detour recommendations */}
                <div className="mt-5 border-t border-border pt-5">
                  <div className="mb-4 flex items-center gap-2">
                    <Navigation
                      size={16}
                      className="text-green-600 dark:text-green-400"
                    />
                    <h4 className="text-sm font-bold text-foreground">
                      Smart detour recommendations
                    </h4>
                  </div>

                  {detourRoutes.length > 0 ? (
                    <div className="space-y-3">
                      {detourRoutes.map((route) => {
                        const hazardsAvoided =
                          result.flaggedComplaints.length -
                          route.flaggedComplaints.length;

                        const extraMinutes = Math.round(
                          (route.totalDuration - result.totalDuration) / 60
                        );

                        const extraDistance =
                          (route.totalDistance - result.totalDistance) /
                          1000;

                        const routeNumber =
                          routeOptions.findIndex(
                            (option) =>
                              option.routeId === route.routeId
                          ) + 1;

                        return (
                          <div
                            key={route.routeId}
                            className="rounded-xl border border-green-500/20 bg-green-500/5 p-4"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <p className="text-sm font-bold text-foreground">
                                  Consider Route {routeNumber}
                                </p>

                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                  This alternative has {hazardsAvoided} fewer
                                  reported issue
                                  {hazardsAvoided === 1 ? "" : "s"} along
                                  the route.
                                </p>
                              </div>

                              <span className="w-fit rounded-full bg-green-500/10 px-3 py-1.5 text-[10px] font-bold text-green-700 dark:text-green-400">
                                {hazardsAvoided} fewer issue
                                {hazardsAvoided === 1 ? "" : "s"}
                              </span>
                            </div>

                            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
                              <span>
                                {extraMinutes > 0
                                  ? `+${extraMinutes} min`
                                  : extraMinutes < 0
                                    ? `${extraMinutes} min`
                                    : "Same travel time"}
                              </span>

                              <span>
                                {extraDistance > 0.05
                                  ? `+${extraDistance.toFixed(1)} km`
                                  : extraDistance < -0.05
                                    ? `${extraDistance.toFixed(1)} km`
                                    : "Same distance"}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setResult(route);
                                setSelectedRouteId(route.routeId);
                                setExpandedHazard(null);
                              }}
                              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-green-700"
                            >
                              Use this detour
                              <ArrowUpRight size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border bg-muted/30 p-4">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {routeOptions.length > 1
                          ? "No alternative route currently has fewer detected civic complaints than your selected route."
                          : "No alternative driving routes were returned by the routing service. Try another journey to explore available alternatives."}
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {/* Metric cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Ruler size={17} />
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Total distance
                  </p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                    {distKm}
                    <span className="ml-1 text-sm font-semibold text-muted-foreground">
                      km
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-green-500/10 text-green-600 dark:text-green-400">
                    <Clock size={17} />
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Estimated time
                  </p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                    ~{durationMin}
                    <span className="ml-1 text-sm font-semibold text-muted-foreground">
                      min
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <div
                    className={`mb-4 flex h-9 w-9 items-center justify-center rounded-xl ${
                      isAllClear
                        ? "bg-green-500/10 text-green-600 dark:text-green-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    <ShieldCheck size={17} />
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Route safety
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold tracking-tight ${
                      isAllClear
                        ? "text-green-600 dark:text-green-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {isAllClear ? "Safe" : "Cautious"}
                  </p>
                </div>
              </div>

              {/* Complaint count chart */}
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <TrendingUp size={16} className="text-primary" />
                      <h3 className="text-sm font-bold text-foreground">
                        Reported issues along route
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Number of reported civic issues detected in each area
                      along your route.
                    </p>
                  </div>

                  {peakArea && (
                    <span className="w-fit rounded-lg bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      Most reported: {peakArea.name} ({peakArea.issues})
                    </span>
                  )}
                </div>

                <div className="h-[210px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={riskChartData}
                      margin={{
                        top: 10,
                        right: 8,
                        left: -20,
                        bottom: 0,
                      }}
                    >
                      <defs>
                        <linearGradient
                          id="smartRouteRisk"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#f59e0b"
                            stopOpacity={0.25}
                          />
                          <stop
                            offset="95%"
                            stopColor="#f59e0b"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="currentColor"
                        opacity={0.1}
                      />

                      <XAxis
                        dataKey="name"
                        tick={{
                          fontSize: 10,
                          fill: "currentColor",
                        }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                      />

                      <YAxis hide domain={[0, "auto"]} />

                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="rounded-xl border border-border bg-card p-3 shadow-xl">
                                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  {payload[0].payload.name}
                                </p>
                                <p className="text-sm font-bold text-foreground">
                                  Reported issues: {payload[0].value}
                                </p>
                              </div>
                            );
                          }

                          return null;
                        }}
                      />

                      <Area
                        type="monotone"
                        dataKey="issues"
                        stroke="#f59e0b"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#smartRouteRisk)"
                        dot={{
                          fill: "#f59e0b",
                          r: 3,
                          strokeWidth: 0,
                        }}
                        activeDot={{
                          r: 5,
                          fill: "#f59e0b",
                          strokeWidth: 0,
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Hazard list */}
              {!isAllClear && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                  <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          size={17}
                          className="text-amber-500"
                        />
                        <h3 className="text-sm font-bold text-foreground">
                          Key hazards along route
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Civic reports detected near your journey.
                      </p>
                    </div>

                    <span className="w-fit rounded-full bg-amber-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      {result.flaggedComplaints.length} active
                    </span>
                  </div>

                  <div className="space-y-3">
                    {result.flaggedComplaints.map((c) => {
                      const isExpanded = expandedHazard === c.id;

                      return (
                        <div
                          key={c.id}
                          className="overflow-hidden rounded-xl border border-border transition-colors hover:border-amber-500/30"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHazard(
                                isExpanded ? null : c.id
                              )
                            }
                            aria-expanded={isExpanded}
                            className="w-full p-4 text-left transition-colors hover:bg-muted/40"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                  <AlertTriangle size={17} />
                                </div>

                                <div className="min-w-0">
                                  <div className="mb-1 flex flex-wrap items-center gap-2">
                                    <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                      {c.category || "Civic"}
                                    </span>

                                    <span className="text-[10px] text-muted-foreground">
                                      2h ago
                                    </span>
                                  </div>

                                  <p className="truncate text-sm font-bold text-foreground">
                                    {c.title}
                                  </p>

                                  <div className="mt-1 flex flex-wrap items-center gap-3">
                                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <MapPin size={11} />
                                      {c.areaName}
                                    </span>

                                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <Route size={11} />
                                      {c.distanceFromRoute}m away
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <ChevronDown
                                size={17}
                                className={`shrink-0 text-muted-foreground transition-transform duration-200 ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="border-t border-border bg-muted/20 px-4 py-4">
                              <div className="rounded-xl border border-border bg-card p-4">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle
                                    size={14}
                                    className="mt-0.5 shrink-0 text-amber-500"
                                  />

                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {result.summary &&
                                    result.flaggedComplaints.length === 1
                                      ? result.summary
                                      : `A ${(c.category || "civic").toLowerCase()} issue has been reported near ${c.areaName}. Approach with caution and maintain a safe distance from the affected area.`}
                                  </p>
                                </div>
                              </div>

                              <Link
                                href={`/reports/${c.id}`}
                                className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary transition-colors hover:opacity-75"
                              >
                                View full report
                                <ChevronRight size={14} />
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* All clear message */}
              {isAllClear && (
                <section className="rounded-2xl border border-green-500/20 bg-green-500/5 p-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-500 text-white">
                      <CheckCircle2 size={21} />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-foreground">
                        No reported issues detected
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {result.summary}
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* Insights sidebar */}
            <aside className="space-y-5">
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
                <div className="mb-5 flex items-center gap-2">
                  <Activity size={16} className="text-primary" />
                  <h3 className="text-sm font-bold text-foreground">
                    Journey insights
                  </h3>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Route safety
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        isAllClear
                          ? "bg-green-500/10 text-green-600 dark:text-green-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {isAllClear ? "No issues detected" : "Caution"}
                    </span>
                  </div>

                  <div className="h-px bg-border" />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Civic issues
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {result.flaggedComplaints.length} detected
                    </span>
                  </div>

                  <div className="h-px bg-border" />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Alternative routes
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {Math.max(routeOptions.length - 1, 0)} available
                    </span>
                  </div>

                  <div className="h-px bg-border" />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Fastest option
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {fastestRoute
                        ? `${Math.round(fastestRoute.totalDuration / 60)} min`
                        : "—"}
                    </span>
                  </div>
                </div>

                <div className="mt-6 rounded-xl bg-muted/50 p-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Route assessment
                  </p>

                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isAllClear ? "bg-green-500" : "bg-amber-500"
                      }`}
                    />
                    <p className="text-xs font-semibold text-foreground">
                      {isAllClear
                        ? "No nearby active hazards detected"
                        : "Potential hazards detected nearby"}
                    </p>
                  </div>
                </div>
              </section>

              {/* Safety tip */}
              <section className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-sm">
                <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/30 blur-3xl" />
                <div className="absolute -bottom-16 -left-12 h-40 w-40 rounded-full bg-green-500/20 blur-3xl" />

                <div className="relative z-10">
                  <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
                    <Lightbulb size={19} />
                  </div>

                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Smart travel tip
                  </p>

                  <p className="text-sm font-medium leading-relaxed text-slate-200">
                    {isAllClear
                      ? "No reported civic issues were detected along this route. Travel safely and stay alert to your surroundings."
                      : detourRoutes.length > 0
                        ? "An alternative route has fewer reported civic issues. Compare its travel time and distance before choosing."
                        : "Review reported civic issues along your journey and remain cautious near affected areas."}
                  </p>

                  <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <ShieldCheck size={13} className="text-green-400" />
                    Civicos route intelligence
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}

      {/* Initial empty state */}
      {!loading && !error && !result && (
        <section className="relative z-10 overflow-hidden rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center sm:py-16">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Route size={29} />
          </div>

          <h3 className="text-lg font-bold tracking-tight text-foreground">
            Ready to explore your route?
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Enter your starting point and destination to discover nearby
            civic complaints and understand potential route hazards.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3 text-[11px] font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Navigation size={13} className="text-primary" />
              Route mapping
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-green-500" />
              Safety checks
            </span>
            <span className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-amber-500" />
              AI insights
            </span>
          </div>
        </section>
      )}

      {/* Interactive map */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MapPin size={17} />
            </div>

            <div>
              <h3 className="text-sm font-bold text-foreground">
                Interactive city map
              </h3>
              <p className="text-xs text-muted-foreground">
                Explore reported issues and your analyzed route.
              </p>
            </div>
          </div>

          <span className="w-fit rounded-full border border-border bg-muted/50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {allReports.length} reported issues
          </span>
        </div>

        <div className="relative h-[420px] w-full bg-muted sm:h-[520px] lg:h-[600px]">
          <SmartRouteMap
            routePoints={result?.routePoints || []}
            sourceCoords={result?.sourceCoords || null}
            destCoords={result?.destCoords || null}
            sourceName={result?.source || ""}
            destName={result?.destination || ""}
            flaggedComplaints={result?.flaggedComplaints || []}
            allReports={allReports}
          />
        </div>
      </section>
    </div>
  );
}
