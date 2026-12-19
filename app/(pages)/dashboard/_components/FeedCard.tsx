
"use client";

import Link from "next/link";
import {
  ArrowUp,
  FileText,
  MapPin,
  MessageSquare,
  ChevronRight,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useUpvoteMutation } from "@/hooks/useUpvoteMutation";
import { getStatusStyle, type ReportStatus } from "@/lib/ui/styleHelpers";

type FeedCardProps = {
  id: string;
  title: string;
  areaName: string;
  category: string;
  status: string;
  upvoteCount: number;
  commentCount: number;
  imgSrc: string | null;
  isEscalated: boolean;
  userUpvoted?: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  REPORTED: "Reported",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  RESOLVED_PENDING_VERIFICATION: "Awaiting Approval",
  CONFIRMED_FIXED: "Confirmed Fixed",
  REOPENED: "Reopened",
  REJECTED: "Rejected",
};

export default function FeedCard({
  id,
  title,
  areaName,
  category,
  status,
  upvoteCount: initialUpvote,
  commentCount,
  imgSrc,
  isEscalated,
  userUpvoted: initialUpvoted = false,
}: FeedCardProps) {
  const upvoteMutation = useUpvoteMutation(id);

  const [upvoteCount, setUpvoteCount] = useState(initialUpvote);
  const [userUpvoted, setUserUpvoted] = useState(initialUpvoted);

  useEffect(() => {
    if (upvoteMutation.data) {
      setUpvoteCount(upvoteMutation.data.upvoteCount);
      setUserUpvoted(upvoteMutation.data.upvoted);
    }
  }, [upvoteMutation.data]);

  async function handleUpvote(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    setUserUpvoted((prev) => !prev);
    setUpvoteCount((prev) => (userUpvoted ? prev - 1 : prev + 1));

    upvoteMutation.mutate();
  }

  useEffect(() => {
    if (upvoteMutation.isError) {
      setUpvoteCount(initialUpvote);
      setUserUpvoted(initialUpvoted);
    }
  }, [upvoteMutation.isError, initialUpvote, initialUpvoted]);

  const statusStyle = getStatusStyle(status as ReportStatus);

  return (
    <Link
      href={`/reports/${id}`}
      className="
        group flex flex-col overflow-hidden rounded-xl
        border border-gray-200 bg-white text-gray-900
        no-underline shadow-sm transition-all duration-300
        hover:-translate-y-1 hover:border-green-400 hover:shadow-lg

        dark:!border-neutral-800
        dark:!bg-black
        dark:!text-white
        dark:hover:!border-green-500
        dark:hover:shadow-green-950/20
      "
    >
      {/* Report Image */}
      <div className="relative h-56 w-full shrink-0 overflow-hidden bg-gray-100 dark:!bg-neutral-950">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-green-50/30 dark:!bg-neutral-950">
            <FileText
              className="text-green-600/30 dark:text-green-400/40"
              size={40}
            />
          </div>
        )}

        {/* Status badges */}
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          <span
            className="rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest"
            style={statusStyle}
          >
            {STATUS_LABEL[status] ?? status.replace(/_/g, " ")}
          </span>

          {isEscalated && (
            <span className="rounded-full bg-red-600 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
              Escalated
            </span>
          )}
        </div>
      </div>

      {/* Report Information */}
      <div className="flex flex-1 flex-col bg-white p-4 transition-colors dark:!bg-black lg:p-6">

        {/* Title and location */}
        <div className="mb-4">
          <h2 className="line-clamp-1 text-lg font-bold text-gray-900 transition-colors group-hover:text-green-600 dark:!text-white dark:group-hover:!text-green-400">
            {title}
          </h2>

          <div className="mt-2 flex items-center gap-2">
            <MapPin
              size={13}
              className="shrink-0 text-gray-400 dark:!text-gray-300"
            />

            <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:!text-gray-300">
              {areaName}
            </p>
          </div>
        </div>

        {/* Category */}
        <p className="mb-6 text-xs font-medium text-gray-500 dark:!text-gray-300">
          Category:{" "}
          <span className="font-bold text-gray-900 dark:!text-white">
            {category.replaceAll("_", " ")}
          </span>
        </p>

        {/* Footer */}
        <div className="mt-auto flex items-center justify-between border-t border-gray-200 pt-4 dark:!border-neutral-800">
          <div className="flex items-center gap-4">

            {/* Upvote */}
            <button
              type="button"
              onClick={handleUpvote}
              disabled={upvoteMutation.isPending}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold transition-all ${
                userUpvoted
                  ? "bg-green-600 text-white shadow-md shadow-green-600/20"
                  : "border border-gray-200 bg-gray-50 text-gray-600 hover:bg-green-50 hover:text-green-600 dark:!border-neutral-700 dark:!bg-neutral-900 dark:!text-white dark:hover:!bg-green-950/40 dark:hover:!text-green-400"
              } ${upvoteMutation.isPending ? "cursor-wait opacity-70" : ""}`}
            >
              <ArrowUp
                className={`h-3.5 w-3.5 ${
                  userUpvoted ? "animate-bounce" : ""
                } ${upvoteMutation.isPending ? "animate-pulse" : ""}`}
              />
              {upvoteCount}
            </button>

            {/* Comments */}
            <div className="flex items-center gap-1.5 text-gray-500 dark:!text-gray-300">
              <MessageSquare size={14} />
              <span className="text-[11px] font-bold">{commentCount}</span>
            </div>
          </div>

          {/* Navigation */}
          <div className="text-green-600 dark:!text-green-400">
            <ChevronRight
              size={18}
              className="transition-transform group-hover:translate-x-1"
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
