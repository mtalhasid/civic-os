import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/server/db/prisma";
import {
  getDepartmentStats,
  getMlaResponsiveness,
  getOverviewStats,
  MIN_SAMPLE,
  type MlaResponsivenessRow,
} from "@/server/stats/leaderboard";
import { StatsCharts } from "@/app/(main)/leaderboard/_components";
import { AuthorityAvatar, PageShell } from "@/app/_components/global";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  MessageSquare,
  Search,
  Timer,
  TrendingUp,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Leaderboard & Authorities",
};
export const dynamic = "force-dynamic";

type SortKey = "responsiveness" | "fastest" | "followups" | "escalated";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "responsiveness", label: "Responsiveness" },
  { key: "fastest", label: "Fastest to acknowledge" },
  { key: "followups", label: "Most follow-ups" },
  { key: "escalated", label: "Most escalated" },
];

function sortMlas(rows: MlaResponsivenessRow[], key: SortKey) {
  const copy = [...rows];
  switch (key) {
    case "fastest":
      return copy.sort(
        (a, b) =>
          (a.medianAckHours ?? Number.POSITIVE_INFINITY) -
          (b.medianAckHours ?? Number.POSITIVE_INFINITY)
      );
    case "followups":
      return copy.sort((a, b) => b.followUps - a.followUps);
    case "escalated":
      return copy.sort((a, b) => b.escalated - a.escalated);
    default:
      return copy.sort((a, b) => b.ackRate - a.ackRate);
  }
}

const MLA_PAGE_SIZE = 10;

function tabHref(tab: string, sort?: string, q?: string, page?: number) {
  const sp = new URLSearchParams();
  if (tab !== "departments") sp.set("tab", tab);
  if (sort && sort !== "responsiveness") sp.set("sort", sort);
  if (q) sp.set("q", q);
  if (page && page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/leaderboard?${qs}` : "/leaderboard";
}

function formatHours(hours: number | null): string {
  if (hours === null) return "-";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function MlaAvatar({ row }: { row: MlaResponsivenessRow }) {
  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted text-sm font-semibold text-primary">
      {row.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={row.photoUrl}
          alt={row.name}
          className="h-full w-full object-cover"
        />
      ) : (
        row.name.charAt(0)
      )}
    </span>
  );
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    sort?: string;
    q?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const { tab = "departments", sort = "responsiveness" } = sp;
  const q = (sp.q ?? "").trim();
  const activeTab = tab === "mlas" ? "mlas" : "departments";
  const sortKey = (
    ["responsiveness", "fastest", "followups", "escalated"].includes(sort)
      ? sort
      : "responsiveness"
  ) as SortKey;

  const [overview, departments, mlaRows, byCategory] = await Promise.all([
    getOverviewStats(),
    getDepartmentStats(),
    getMlaResponsiveness(),
    prisma.report.groupBy({ by: ["category"], _count: { id: true } }),
  ]);

  const categoryData: { name: string; count: number }[] = byCategory
  .map((c: { category: string; _count: { id: number } }) => ({
    name: c.category.replace(/_/g, " "),
    count: c._count.id,
  }))
  .sort(
    (a: { name: string; count: number }, b: { name: string; count: number }) =>
      b.count - a.count
  );

  const sortedMlas = sortMlas(mlaRows, sortKey);
  const combined = [...sortedMlas.filter((r) => r.ranked), ...sortedMlas.filter((r) => !r.ranked)];
  const qLower = q.toLowerCase();
  const filteredMlas = qLower
    ? combined.filter(
        (r) =>
          r.name.toLowerCase().includes(qLower) ||
          r.constituency.toLowerCase().includes(qLower)
      )
    : combined;
  const mlaTotalPages = Math.max(
    1,
    Math.ceil(filteredMlas.length / MLA_PAGE_SIZE)
  );
  const mlaPage = Math.min(
    Math.max(1, parseInt(sp.page ?? "1", 10) || 1),
    mlaTotalPages
  );
  const pagedMlas = filteredMlas.slice(
    (mlaPage - 1) * MLA_PAGE_SIZE,
    mlaPage * MLA_PAGE_SIZE
  );
  const mlaRankById = new Map(
    sortedMlas
      .filter((r) => r.ranked)
      .map((r, i) => [r.mlaId, i + 1])
  );
  const rankedCount = sortedMlas.filter((r) => r.ranked).length;

  const topDepartments = [...departments]
    .filter((d) => d.total > 0)
    .sort((a, b) => b.resolutionRate - a.resolutionRate)
    .slice(0, 5);
  const topMlas = sortedMlas.filter((r) => r.ranked).slice(0, 5);

  const summary = [
    {
      label: "Reported",
      value: overview.totalReported,
      icon: FileText,
      accent: "text-amber-500",
      surface: "bg-amber-500/10",
    },
    {
      label: "Resolved",
      value: overview.totalResolved,
      icon: CheckCircle2,
      accent: "text-green-500",
      surface: "bg-green-500/10",
    },
    {
      label: "Escalated",
      value: overview.totalEscalated,
      icon: TrendingUp,
      accent: "text-rose-500",
      surface: "bg-rose-500/10",
    },
    {
      label: "MLA acknowledgments",
      value: overview.mlaAcknowledgments,
      icon: MessageSquare,
      accent: "text-violet-500",
      surface: "bg-violet-500/10",
    },
  ];

  return (
    <PageShell>
      <main className="min-w-0 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto w-full max-w-[1400px] space-y-8">
          <section>
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BarChart3 size={15} />
              </span>
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Civic intelligence
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Leaderboard &amp; authorities
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Department delivery performance and MLA responsiveness on
              escalated civic issues.
            </p>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {summary.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div
                    className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${stat.surface} ${stat.accent}`}
                  >
                    <Icon size={17} />
                  </div>
                  <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                    {stat.value.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
              );
            })}
          </section>

          <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6 xl:col-span-1">
              <div className="mb-5">
                <h3 className="font-semibold text-foreground">
                  Issues by category
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Distribution of reported issues
                </p>
              </div>
              <StatsCharts data={categoryData} />
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6 xl:col-span-2">
              <div className="mb-5">
                <h3 className="font-semibold text-foreground">Top rankings</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Best performing bodies and MLAs this period
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <RankingList
                  title="Top 5 corporations"
                  empty="No department data yet."
                  rows={topDepartments.map((d) => ({
                    key: d.body,
                    rank: topDepartments.indexOf(d) + 1,
                    name: d.name,
                    sub: d.type,
                    photoUrl: d.photoUrl,
                    metric: `${d.resolutionRate.toFixed(0)}% resolved`,
                  }))}
                />
                <RankingList
                  title="Top 5 MLAs"
                  empty="Not enough escalations to rank yet."
                  rows={topMlas.map((r) => ({
                    key: r.mlaId,
                    rank: mlaRankById.get(r.mlaId) ?? 0,
                    name: r.name,
                    sub: r.constituency,
                    photoUrl: r.photoUrl,
                    metric: `${r.ackRate.toFixed(0)}% ack rate`,
                  }))}
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(["departments", "mlas"] as const).map((t) => (
                  <Link
                    key={t}
                    href={tabHref(t, sortKey, q)}
                    className={`rounded-xl border px-4 py-2 text-xs font-semibold capitalize transition-all ${
                      activeTab === t
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {t}
                  </Link>
                ))}
              </div>
            </div>

            {activeTab === "departments" ? (
              <DepartmentsGrid departments={departments} />
            ) : (
              <MlaSection
                paged={pagedMlas}
                total={filteredMlas.length}
                rankedCount={rankedCount}
                sortKey={sortKey}
                q={q}
                page={mlaPage}
                totalPages={mlaTotalPages}
                rankById={mlaRankById}
              />
            )}
          </section>


        </div>
      </main>
    </PageShell>
  );
}

function DepartmentsGrid({
  departments,
}: {
  departments: Awaited<ReturnType<typeof getDepartmentStats>>;
}) {
  if (departments.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No department data yet.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {departments.map((d) => (
        <div
          key={d.body}
          className="rounded-xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AuthorityAvatar name={d.name} src={d.photoUrl} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {d.name}
              </p>
              <p className="text-[11px] font-medium text-muted-foreground">
                {d.type}
              </p>
            </div>
            {d.total === 0 && (
              <span className="rounded-md bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                No reports yet
              </span>
            )}
          </div>

          {d.total === 0 ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Reports routed to this body will appear here.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {d.resolutionRate.toFixed(0)}%
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Resolution
                </p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {d.open}
                </p>
                <p className="text-[10px] text-muted-foreground">Open</p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-rose-500">
                  {d.overdue}
                </p>
                <p className="text-[10px] text-muted-foreground">Overdue</p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {d.avgDaysToResolve !== null
                    ? `${d.avgDaysToResolve.toFixed(1)}d`
                    : "-"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Avg days
                </p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {d.reopened}
                </p>
                <p className="text-[10px] text-muted-foreground">Reopened</p>
              </div>
              <div className="rounded-lg bg-muted/60 px-2 py-2">
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {d.total}
                </p>
                <p className="text-[10px] text-muted-foreground">Total</p>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function RankingList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: {
    key: string;
    rank: number;
    name: string;
    sub: string;
    photoUrl: string | null;
    metric: string;
  }[];
  empty: string;
}) {
  return (
    <div>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-xl bg-muted/60 px-4 py-6 text-center text-xs text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.key}
              className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5"
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  r.rank <= 3
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {r.rank}
              </span>
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-xs font-semibold text-primary">
                {r.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={r.photoUrl}
                    alt={r.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  r.name.charAt(0)
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {r.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {r.sub}
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-green-600">
                {r.metric}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function MlaSection({
  paged,
  total,
  rankedCount,
  sortKey,
  q,
  page,
  totalPages,
  rankById,
}: {
  paged: MlaResponsivenessRow[];
  total: number;
  rankedCount: number;
  sortKey: SortKey;
  q: string;
  page: number;
  totalPages: number;
  rankById: Map<string, number>;
}) {
  const from = total === 0 ? 0 : (page - 1) * MLA_PAGE_SIZE + 1;
  const to = Math.min(page * MLA_PAGE_SIZE, total);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {rankedCount} MLAs ranked · minimum {MIN_SAMPLE} escalations
          {q && ` · ${total} match${total === 1 ? "" : "es"} for "${q}"`}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {SORT_OPTIONS.map((o) => (
            <Link
              key={o.key}
              href={tabHref("mlas", o.key, q)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                sortKey === o.key
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {o.label}
            </Link>
          ))}
        </div>
      </div>

      <form
        action="/leaderboard"
        method="get"
        className="mb-5 flex max-w-md gap-2"
      >
        <input type="hidden" name="tab" value="mlas" />
        <input type="hidden" name="sort" value={sortKey} />
        <div className="relative flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search MLA or constituency..."
            className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
        </div>
        <button
          type="submit"
          className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Search
        </button>
      </form>

      {paged.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {q ? `No MLAs match "${q}".` : "No MLA data yet."}
        </p>
      ) : (
        <>
          <div className="space-y-3 lg:hidden">
            {paged.map((row) => (
              <MlaMobileCard
                key={row.mlaId}
                row={row}
                rank={row.ranked ? (rankById.get(row.mlaId) ?? null) : null}
              />
            ))}
          </div>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "MLA",
                    "Escalated",
                    "Ack rate",
                    "Median response",
                    "Follow-ups",
                    "No response",
                    "Constituency outcomes",
                  ].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-3 py-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map((row) => (
                  <MlaTableRow
                    key={row.mlaId}
                    row={row}
                    rank={row.ranked ? (rankById.get(row.mlaId) ?? null) : null}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              Showing {from}–{to} of {total}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={tabHref("mlas", sortKey, q, page - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ChevronLeft size={13} /> Prev
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground/50">
                  <ChevronLeft size={13} /> Prev
                </span>
              )}
              <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                {page} / {totalPages}
              </span>
              {page < totalPages ? (
                <Link
                  href={tabHref("mlas", sortKey, q, page + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  Next <ChevronRight size={13} />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground/50">
                  Next <ChevronRight size={13} />
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MlaMobileCard({
  row,
  rank,
}: {
  row: MlaResponsivenessRow;
  rank: number | null;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        {rank !== null && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
            #{rank}
          </span>
        )}
        <MlaAvatar row={row} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {row.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {row.constituency}
          </p>
        </div>
      </div>

      {!row.ranked ? (
        <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground">
          Not enough data yet - needs {MIN_SAMPLE} escalations
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <p className="text-sm font-bold tabular-nums text-foreground">
              {row.ackRate.toFixed(0)}%
            </p>
            <p className="text-[10px] text-muted-foreground">
              Ack rate ({row.acknowledged}/{row.escalated})
            </p>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <p className="text-sm font-bold tabular-nums text-foreground">
              {formatHours(row.medianAckHours)}
            </p>
            <p className="text-[10px] text-muted-foreground">Median response</p>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <p className="text-sm font-bold tabular-nums text-foreground">
              {row.followUps}
            </p>
            <p className="text-[10px] text-muted-foreground">Follow-ups</p>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <p className="text-sm font-bold tabular-nums text-rose-500">
              {row.noResponse}
            </p>
            <p className="text-[10px] text-muted-foreground">No response</p>
          </div>
        </div>
      )}

      {row.outcomes.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Constituency outcomes
          </p>
          <div className="flex flex-wrap gap-1.5">
            {row.outcomes.map((o) => (
              <span
                key={o.body}
                className="rounded-md bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground"
              >
                {o.name}: {o.resolved} fixed · {o.open} open
                {o.overdue > 0 ? ` · ${o.overdue} overdue` : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MlaTableRow({
  row,
  rank,
}: {
  row: MlaResponsivenessRow;
  rank: number | null;
}) {
  return (
    <tr className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/30">
      <td className="px-3 py-3">
        <div className="flex items-center gap-3">
          {rank !== null && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
              #{rank}
            </span>
          )}
          <MlaAvatar row={row} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {row.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {row.constituency}
            </p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-sm tabular-nums text-foreground">
        {row.ranked ? row.escalated : "-"}
      </td>
      <td className="px-3 py-3">
        {row.ranked ? (
          <span className="text-sm font-semibold tabular-nums text-green-600">
            {row.ackRate.toFixed(0)}%
          </span>
        ) : (
          <span className="text-xs font-medium text-muted-foreground">
            Not enough data yet
          </span>
        )}
      </td>
      <td className="px-3 py-3">
        {row.ranked ? (
          <span className="flex items-center gap-1.5 text-sm tabular-nums text-foreground">
            <Timer size={13} className="text-muted-foreground" />
            {formatHours(row.medianAckHours)}
          </span>
        ) : (
          "-"
        )}
      </td>
      <td className="px-3 py-3 text-sm tabular-nums text-foreground">
        {row.ranked ? row.followUps : "-"}
      </td>
      <td className="px-3 py-3">
        {row.ranked ? (
          <span
            className={`text-sm font-semibold tabular-nums ${
              row.noResponse > 0 ? "text-rose-500" : "text-foreground"
            }`}
          >
            {row.noResponse}
          </span>
        ) : (
          "-"
        )}
      </td>
      <td className="px-3 py-3">
        {row.outcomes.length === 0 ? (
          <span className="text-xs text-muted-foreground">-</span>
        ) : (
          <div className="flex max-w-[280px] flex-wrap gap-1.5">
            {row.outcomes.map((o) => (
              <span
                key={o.body}
                className="rounded-md bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground"
              >
                {o.name}: {o.resolved} fixed, {o.open} open
                {o.overdue > 0 ? `, ${o.overdue} overdue` : ""}
              </span>
            ))}
          </div>
        )}
      </td>
    </tr>
  );
}
