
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
      className="group flex flex-col overflow-hidden rounded-md border border-[var(--border)] bg-white text-gray-900 no-underline transition-all hover:border-green-400 dark:bg-gray-900 dark:text-gray-100 dark:hover:border-green-500"
    >
      <div className="relative h-56 w-full shrink-0 overflow-hidden bg-gray-50 dark:bg-gray-800">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-green-50/30 dark:bg-green-950/20">
            <FileText className="text-green-600/30 dark:text-green-400/40" size={40} />
          </div>
        )}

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

      <div className="flex flex-1 flex-col p-4 lg:p-6">
        <div className="mb-3">
          <h2 className="line-clamp-1 text-lg font-bold text-gray-900 transition-colors group-hover:text-green-600 dark:text-gray-100 dark:group-hover:text-green-400">
            {title}
          </h2>

          <div className="mt-1.5 flex items-center gap-2">
            <MapPin size={12} className="text-gray-400 dark:text-gray-500" />
            <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
              {areaName}
            </p>
          </div>
        </div>

        <p className="mb-6 text-xs font-medium text-gray-500 dark:text-gray-400">
          Category:{" "}
          <span className="font-bold text-gray-900 dark:text-gray-100">
            {category.replaceAll("_", " ")}
          </span>
        </p>

        <div className="mt-auto flex items-center justify-between border-t border-gray-100 pt-4 dark:border-gray-700">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleUpvote}
              disabled={upvoteMutation.isPending}
              className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold transition-all ${
                userUpvoted
                  ? "bg-green-600 text-white shadow-md shadow-green-600/20"
                  : "border border-gray-200 bg-gray-50 text-gray-600 hover:bg-green-50 hover:text-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-green-950/40 dark:hover:text-green-400"
              } ${upvoteMutation.isPending ? "cursor-wait opacity-70" : ""}`}
            >
              <ArrowUp
                className={`h-3.5 w-3.5 ${
                  userUpvoted ? "animate-bounce" : ""
                } ${upvoteMutation.isPending ? "animate-pulse" : ""}`}
              />
              {upvoteCount}
            </button>

            <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
              <MessageSquare size={14} />
              <span className="text-[11px] font-bold">{commentCount}</span>
            </div>
          </div>

          <div className="text-green-600 dark:text-green-400">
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
