
import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { REPORT_CATEGORIES } from "@/lib/reports/categories";
import FeedCard from "@/app/(pages)/dashboard/_components/FeedCard";
import ReportsGlobalMapClient from "@/app/(pages)/reports/_components/ReportsGlobalMapClient";
import { PageShell } from "@/components/global/AppSidebar";
import { Filter, ChevronRight, Map as MapIcon } from "lucide-react";

export const metadata: Metadata = { title: "Reports Feed" };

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

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{
    sort?: string;
    category?: string;
    status?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;

  const feedSort = (SORT_OPTIONS.find((s) => s.value === params.sort)?.value ?? "latest") as (typeof SORT_OPTIONS)[number]["value"];
  const feedCategory = params.category ?? "";
  const feedStatus = params.status ?? "";
  const feedPage = Math.max(1, parseInt(params.page ?? "1", 10));

  const session = await requireServerSession();
  const user = session?.user as { id: string; name: string; role: string } | undefined;
  const userId = user?.id ?? null;

  const feedWhere: Record<string, unknown> = {};
  if (feedCategory) feedWhere.category = feedCategory;
  if (feedSort === "oldest-unresolved") {
    feedWhere.status = { in: ["REPORTED", "ASSIGNED", "IN_PROGRESS", "RESOLVED_PENDING_VERIFICATION", "REOPENED"] };
  }
  if (feedStatus === "open") feedWhere.status = { in: ["REPORTED", "ASSIGNED"] };
  else if (feedStatus === "in_progress") feedWhere.status = "IN_PROGRESS";
  else if (feedStatus === "resolved") feedWhere.status = { in: ["CONFIRMED_FIXED", "RESOLVED_PENDING_VERIFICATION"] };
  else if (feedStatus === "reopened") feedWhere.status = "REOPENED";

  const feedOrderBy =
    feedSort === "upvoted" ? [{ upvoteCount: "desc" as const }, { createdAt: "desc" as const }]
    : feedSort === "oldest-unresolved" ? { createdAt: "asc" as const }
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
    ? (await prisma.upvote.findMany({
        where: { userId, issueId: { in: feedReports.map((r: any) => r.id) } },
        select: { issueId: true },
      })).map((u: any) => u.issueId)
    : [];

  const feedMapReports = await prisma.report.findMany({
    where: { latitude: { not: null }, longitude: { not: null }, ...feedWhere },
    select: { id: true, title: true, areaName: true, category: true, latitude: true, longitude: true },
  });
  const feedMapReportsClean = feedMapReports
    .filter((r: any) => r.latitude !== null && r.longitude !== null)
    .map((r: any) => ({ id: r.id, title: r.title, areaName: r.areaName, category: r.category, latitude: r.latitude as number, longitude: r.longitude as number }));

  const feedTotalPages = Math.ceil(feedTotal / PAGE_SIZE);

  const feedParams = (overrides: Record<string, string>) =>
    new URLSearchParams({
      ...(feedSort && { sort: feedSort }),
      ...(feedCategory && { category: feedCategory }),
      ...(feedStatus && { status: feedStatus }),
      ...overrides,
    }).toString();

  return (
    <PageShell>
      <div className="p-4 lg:p-8 max-w-full overflow-x-hidden">

        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-6">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
              Public Reports
            </h1>
            <p className="text-xs text-gray-400 dark:text-gray-300 font-bold uppercase tracking-widest mt-1">
              Showing {feedReports.length} of {feedTotal.toLocaleString()} results
            </p>
          </div>

          {/* Filters */}
          <form action="/feed" method="get" className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <input type="hidden" name="page" value="1" />
            <select
              name="category"
              defaultValue={feedCategory}
              className="h-10 px-3 bg-white border border-gray-200 rounded-md text-xs font-bold text-gray-600 dark:text-white outline-none hover:border-green-300 transition-all cursor-pointer"
            >
              <option value="">All Categories</option>
              {REPORT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>

            <select
              name="status"
              defaultValue={feedStatus}
              className="h-10 px-3 bg-white border border-gray-200 rounded-md text-xs font-bold text-gray-600 dark:text-white outline-none hover:border-green-300 transition-all cursor-pointer"
            >
              {STATUS_FILTER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>

            <select
              name="sort"
              defaultValue={feedSort}
              className="h-10 px-3 bg-green-50 border border-green-100 rounded-md text-xs font-bold text-green-600 dark:text-green-800 outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>

            <button
              type="submit"
              className="flex items-center justify-center gap-2 h-10 px-4 bg-white border border-gray-200 rounded-md text-xs font-bold text-gray-500 dark:text-white hover:border-green-300 transition-all"
            >
              <Filter size={16} /> Apply
            </button>
          </form>
        </div>

        {/* Map */}
        <div className="bg-white border border-gray-100 rounded-md overflow-hidden mb-8">
          <div className="px-4 lg:px-6 py-3 lg:py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 bg-green-50 text-green-600 rounded-md flex items-center justify-center">
              <MapIcon size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Issue Map
              </h2>
              <p className="text-[10px] text-gray-400 dark:text-gray-300 font-bold uppercase tracking-widest">
                {feedMapReportsClean.length} geo-tagged reports
              </p>
            </div>
          </div>
          <div className="h-[min(50vh,350px)] lg:h-[480px]">
            <ReportsGlobalMapClient reports={feedMapReportsClean} />
          </div>
        </div>

        {/* Feed cards */}
        {feedReports.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-gray-400 dark:text-gray-300 font-bold">
              No issues match your filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {feedReports.map((r: any) => {
              const main = r.images[0];
              const daysOpen = Math.floor((Date.now() - new Date(r.createdAt).getTime()) / (1000 * 60 * 60 * 24));
              return (
                <FeedCard
                  key={r.id}
                  id={r.id}
                  title={r.title}
                  areaName={r.areaName}
                  category={r.category}
                  status={r.status}
                  upvoteCount={r.upvoteCount}
                  commentCount={r._count.comments}
                  imgSrc={main ? main.url : null}
                  isEscalated={daysOpen >= 30 && !["CONFIRMED_FIXED", "REJECTED"].includes(r.status)}
                  userUpvoted={upvotedIds.includes(r.id)}
                />
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {feedTotalPages > 1 && (
          <div className="flex justify-center pt-8 lg:pt-12">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto max-w-full">
              {feedPage > 1 && (
                <Link
                  href={`/feed?${feedParams({ page: String(feedPage - 1) })}`}
                  className="flex items-center justify-center gap-2 px-5 lg:px-8 py-3 lg:py-4 bg-white border-2 border-gray-100 rounded-md text-sm font-bold text-gray-500 dark:text-white hover:border-green-600 hover:text-green-600 transition-all no-underline"
                >
                  ← Previous
                </Link>
              )}

              <span className="flex items-center justify-center px-4 lg:px-6 py-3 lg:py-4 bg-green-50 text-green-600 font-bold text-sm rounded-md border border-green-100">
                Page {feedPage} of {feedTotalPages}
              </span>

              {feedPage < feedTotalPages && (
                <Link
                  href={`/feed?${feedParams({ page: String(feedPage + 1) })}`}
                  className="group flex items-center justify-center gap-2 px-5 lg:px-8 py-3 lg:py-4 bg-white border-2 border-gray-100 rounded-md text-sm font-bold text-gray-500 dark:text-white hover:border-green-600 hover:text-green-600 transition-all no-underline"
                >
                  Load More <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </Link>
              )}
            </div>
          </div>
        )}

      </div>
    </PageShell>
  );
}
