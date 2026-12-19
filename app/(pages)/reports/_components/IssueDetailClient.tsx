
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useUpvoteMutation } from "@/hooks/useUpvoteMutation";
import { useAddCommentMutation } from "@/hooks/useAddCommentMutation";
import { useUIStore } from "@/app/_store/ui";
import { getStatusStyle, type ReportStatus } from "@/lib/ui/styleHelpers";
import {
  ArrowUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Send,
  MessageSquare,
  AlertCircle,
  MapPin,
  Users,
  Camera,
  Maximize2,
  Share2,
  Flag,
  MessageCircle,
  ExternalLink,
  HardHat,
} from "lucide-react";
import SingleMapClient from "@/app/(pages)/reports/_components/SingleMapClient";
import AuthorityAvatar from "@/components/ui/AuthorityAvatar";
import ReportTimeline from "@/app/(pages)/reports/_components/timeline/ReportTimeline";
import NextStepPanel from "@/app/(pages)/reports/_components/timeline/NextStepPanel";
import type { PermissionActor } from "@/lib/reports/permissions";

type TimelineEntry = {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  note: string | null;
  createdAt: string;
};

type Comment = {
  id: string;
  content: string;
  isOfficial: boolean;
  createdAt: string;
  user: { id: string; name: string; role: string; photoUrl?: string | null };
};

type ReportImage = {
  id: string;
  isMain: boolean;
  url: string;
};

type Report = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  severity?: string | null;
  areaName: string;
  mlaName: string | null;
  constituencyName: string | null;
  assignedMla?: {
    id: string;
    name: string;
    photoUrl: string | null;
    constituency: string | null;
    party: string | null;
  } | null;
  assignedAuthority?: {
    id: string;
    name: string;
    authorityBody: string | null;
    photoUrl?: string | null;
  } | null;
  assignedWing?: string | null;
  assignedZone?: string | null;
  routingConfidence?: string | null;
  latitude: number | null;
  longitude: number | null;
  createdById: string;
  assignedAuthorityId: string | null;
  assignedMlaId: string | null;
  reporterName?: string | null;
  citizenPhotoUrl: string | null;
  fixPhotoUrl: string | null;
  rejectionReason: string | null;
  upvoteCount: number;
  escalated: boolean;
  escalatedAt: string | null;
  dueAt: string | null;
  mlaInformedAt: string | null;
  mlaDueAt: string | null;
  mlaAcknowledgedAt: string | null;
  citizenVerified: boolean | null;
  createdAt: string;
  updatedAt: string;
  images: ReportImage[];
  timeline: TimelineEntry[];
  comments: Comment[];
  createdBy: { id: string; name: string; role: string; photoUrl?: string | null };
};

const STATUS_CONFIG: Record<string, { label: string }> = {
  REPORTED: { label: "Reported" },
  ASSIGNED: { label: "Assigned" },
  IN_PROGRESS: { label: "In Progress" },
  RESOLVED_PENDING_VERIFICATION: {
    label: "Resolved (Awaiting Citizen Approval)",
  },
  CONFIRMED_FIXED: { label: "Confirmed Fixed" },
  REOPENED: { label: "Reopened" },
  REJECTED: { label: "Rejected" },
};

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function daysSince(dateStr: string) {
  return Math.floor(
    (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24)
  );
}

export default function IssueDetailClient({
  initialReport,
  initialUserUpvoted,
}: {
  initialReport: Report;
  initialUserUpvoted: boolean;
}) {
  const { data: session } = useSession();
  const user = session?.user;

  const [report, setReport] = useState<Report>(initialReport);
  const [userUpvoted, setUserUpvoted] = useState(initialUserUpvoted);
  const [upvoteCount, setUpvoteCount] = useState(initialReport.upvoteCount);

  const { openLightbox } = useUIStore();

  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState<Comment[]>(initialReport.comments);

  const upvoteMutation = useUpvoteMutation(report.id);
  const addCommentMutation = useAddCommentMutation();

  useEffect(() => {
    if (addCommentMutation.isSuccess) {
      refreshReport();
    }
  }, [addCommentMutation.isSuccess]);

  async function refreshReport() {
    const res = await fetch(`/api/reports/${report.id}`);

    if (res.ok) {
      const data = await res.json();
      setReport(data.report);
      setComments(data.report.comments);
      setUpvoteCount(data.report.upvoteCount);
      setUserUpvoted(data.userUpvoted);
    }
  }

  function handleUpvote() {
    const nextUpvoted = !userUpvoted;
    setUserUpvoted(nextUpvoted);
    setUpvoteCount((prev) => (nextUpvoted ? prev + 1 : prev - 1));

    upvoteMutation.mutate(undefined, {
      onSuccess: (data) => {
        setUpvoteCount(data.upvoteCount);
        setUserUpvoted(data.upvoted);
      },
      onError: () => {
        setUpvoteCount(initialReport.upvoteCount);
        setUserUpvoted(initialUserUpvoted);
      },
    });
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;

    addCommentMutation.mutate(
      { reportId: report.id, content: commentText },
      {
        onSuccess: () => {
          setCommentText("");
        },
      }
    );
  }

  const mainImage = report.images.find((x) => x.isMain);
  const mainSrc = mainImage ? mainImage.url : null;
  const workImages = report.images.filter(
    (x) => !x.isMain && x.url !== report.fixPhotoUrl
  );
  const statusConfig = STATUS_CONFIG[report.status] ?? {
    label: report.status,
  };
  const statusStyle = getStatusStyle(report.status as ReportStatus);
  const actor: PermissionActor | null = user?.id
    ? {
        id: user.id,
        role: user.role,
        authorityBody: user.authorityBody ?? null,
        mlaId: user.mlaId ?? null,
      }
    : null;
  const daysOpen = daysSince(report.createdAt);
  const isEscalated =
    report.escalated ||
    (daysOpen >= 30 &&
      !["CONFIRMED_FIXED", "REJECTED"].includes(report.status));
  const reporterDisplayName =
    report.reporterName?.trim() || report.createdBy.name;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 transition-colors">
      <header className="sticky top-0 z-10 border-b border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 transition-colors">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-3 lg:py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                  {report.id.slice(0, 8).toUpperCase()}
                </span>

                <span className="w-1 h-1 bg-slate-300 dark:bg-gray-600 rounded-full" />

                <span className="text-[10px] font-bold text-green-600 dark:text-green-400 uppercase tracking-wider">
                  {report.category.replaceAll("_", " ")}
                </span>

                {report.areaName && (
                  <>
                    <span className="w-1 h-1 bg-slate-300 dark:bg-gray-600 rounded-full" />
                    <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider flex items-center gap-1">
                      <MapPin size={10} /> {report.areaName}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-sm lg:text-base font-bold text-slate-900 dark:text-gray-100 leading-tight line-clamp-2 lg:truncate lg:max-w-lg">
                {report.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 lg:gap-3 flex-shrink-0 flex-wrap">
            <button
              onClick={handleUpvote}
              disabled={upvoteMutation.isPending}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-sm font-bold transition-all ${
                userUpvoted
                  ? "bg-green-50 dark:bg-green-950/40 border-green-300 dark:border-green-800 text-green-600 dark:text-green-300"
                  : "bg-white dark:bg-gray-800 border-slate-200 dark:border-gray-700 text-slate-500 dark:text-gray-300 hover:border-green-300"
              } ${upvoteMutation.isPending ? "opacity-70 cursor-wait" : ""}`}
            >
              <ArrowUp
                className={`h-4 w-4 ${
                  upvoteMutation.isPending ? "animate-pulse" : ""
                }`}
              />
              {upvoteCount}
            </button>

            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border"
              style={statusStyle}
            >
              <Clock size={11} />
              {statusConfig.label}
            </div>

            {isEscalated && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 rounded-md text-[10px] font-bold uppercase tracking-wider border border-red-200 dark:border-red-900">
                <AlertCircle size={11} /> Escalated · {daysOpen}d
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {mainSrc && (
              <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-md overflow-hidden">
                <div
                  className="aspect-video relative group cursor-pointer"
                  onClick={() => mainSrc && openLightbox(mainSrc)}
                >
                  <img
                    src={mainSrc}
                    alt="Before - Citizen's Report"
                    className="w-full h-full object-cover"
                  />

                  <div className="absolute bottom-4 right-4 flex gap-2">
                    <button
                      className="p-2 bg-white/90 dark:bg-gray-800/90 backdrop-blur rounded-md text-slate-700 dark:text-gray-200 hover:text-green-600 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (mainSrc) openLightbox(mainSrc);
                      }}
                    >
                      <Maximize2 size={18} />
                    </button>

                    <button className="p-2 bg-white/90 dark:bg-gray-800/90 backdrop-blur rounded-md text-slate-700 dark:text-gray-200 hover:text-green-600 transition-colors">
                      <Camera size={18} />
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-gray-800 border-t border-slate-100 dark:border-gray-700 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-950 flex items-center justify-center text-green-600 dark:text-green-300 font-bold text-sm overflow-hidden">
                      {report.createdBy.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={report.createdBy.photoUrl}
                          alt={reporterDisplayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        reporterDisplayName.charAt(0)
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-gray-100">
                        {reporterDisplayName}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-gray-400">
                        {formatDate(report.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {workImages.length > 0 && (
              <div className="bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900 rounded-md overflow-hidden">
                <div className="px-5 py-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-100 dark:border-amber-900 flex items-center gap-2">
                  <HardHat size={16} className="text-amber-600 dark:text-amber-400" />
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                    {report.status === "IN_PROGRESS" || report.status === "REOPENED"
                      ? "Work in Progress — Department Photos"
                      : "Progress Photos — Department Updates"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 p-4">
                  {workImages.map((img) => (
                    <div
                      key={img.id}
                      className="aspect-video rounded overflow-hidden cursor-pointer group"
                      onClick={() => openLightbox(img.url)}
                    >
                      <img
                        src={img.url}
                        alt="Department progress photo"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {report.fixPhotoUrl && (
              <div className="bg-white dark:bg-gray-900 border border-green-200 dark:border-green-900 rounded-md overflow-hidden">
                <div className="px-5 py-3 bg-green-50 dark:bg-green-950/40 border-b border-green-100 dark:border-green-900 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-green-600 dark:text-green-400" />
                  <span className="text-xs font-bold text-green-700 dark:text-green-300">
                    After - Authority&apos;s Fix (Proof of Work)
                  </span>
                </div>

                <div
                  className="aspect-video cursor-pointer"
                  onClick={() =>
                    report.fixPhotoUrl && openLightbox(report.fixPhotoUrl)
                  }
                >
                  <img
                    src={report.fixPhotoUrl}
                    alt="After fix"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            {report.status === "REJECTED" && report.rejectionReason && (
              <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md p-5">
                <p className="text-xs font-bold text-red-600 dark:text-red-300 mb-1">
                  Rejection Reason (Public)
                </p>
                <p className="text-sm text-red-800 dark:text-red-200">
                  {report.rejectionReason}
                </p>
              </div>
            )}

            <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-md p-6">
              <h3 className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <MessageCircle size={14} /> Citizen Testimony
              </h3>

              <p className="text-slate-700 dark:text-gray-300 leading-relaxed text-sm italic border-l-4 border-green-200 dark:border-green-800 pl-4 py-1">
                &ldquo;{report.description}&rdquo;
              </p>
            </div>

            <ReportTimeline
              report={report}
              events={report.timeline}
              authorities={{
                department: report.assignedAuthority ?? null,
                mla:
                  report.assignedMla ??
                  (report.mlaName
                    ? {
                        name: report.mlaName,
                        photoUrl: null,
                        constituency: report.constituencyName,
                      }
                    : null),
              }}
            />

            <NextStepPanel
              report={report}
              events={report.timeline}
              authorities={{
                department: report.assignedAuthority ?? null,
                mla:
                  report.assignedMla ??
                  (report.mlaName
                    ? {
                        name: report.mlaName,
                        photoUrl: null,
                        constituency: report.constituencyName,
                      }
                    : null),
              }}
              actor={actor}
              onChanged={refreshReport}
            />
          </div>

          <div className="space-y-5">
            <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-md overflow-hidden">
              <div className="h-44 bg-slate-100 dark:bg-gray-800 relative">
                {report.latitude && report.longitude ? (
                  <SingleMapClient
                    lat={report.latitude}
                    lng={report.longitude}
                    category={report.category}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-400 dark:text-gray-500">
                    No coordinates available
                  </div>
                )}

                <div className="absolute bottom-3 right-3 pointer-events-none z-10">
                  <button className="p-2 bg-white/90 dark:bg-gray-800/90 backdrop-blur rounded-md text-slate-700 dark:text-gray-200 hover:text-green-600 transition-colors pointer-events-auto">
                    <ExternalLink size={15} />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-100 dark:bg-gray-800 rounded-md flex items-center justify-center text-slate-500 dark:text-gray-400">
                    <MapPin size={15} />
                  </div>

                  <div>
                    <p className="text-[9px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                      Area
                    </p>
                    <p className="text-xs font-bold text-slate-900 dark:text-gray-100">
                      {report.areaName}
                    </p>
                  </div>
                </div>

                {report.constituencyName && (
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-slate-100 dark:bg-gray-800 rounded-md flex items-center justify-center text-slate-500 dark:text-gray-400">
                      <Users size={15} />
                    </div>

                    <div>
                      <p className="text-[9px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                        Constituency
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-gray-100">
                        {report.constituencyName}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {(report.assignedAuthority || report.mlaName) && (
              <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-md p-5">
                <h3 className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider mb-4">
                  Assigned Authority
                </h3>

                {report.assignedAuthority && (
                  <div className="flex items-center gap-3 mb-4">
                    <AuthorityAvatar
                      name={report.assignedAuthority.name}
                      src={report.assignedAuthority.photoUrl ?? null}
                      size={44}
                    />

                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100 leading-tight line-clamp-1">
                        {report.assignedAuthority.name}
                      </h4>

                      <p className="text-[10px] text-slate-500 dark:text-gray-400 font-medium">
                        {[
                          report.assignedWing,
                          report.assignedZone ? `Zone ${report.assignedZone}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Department"}
                      </p>
                    </div>
                  </div>
                )}

                {report.mlaName && (
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-green-600 rounded-md overflow-hidden flex items-center justify-center text-white text-lg font-bold shrink-0">
                      {report.assignedMla?.photoUrl ? (
                        <img
                          src={report.assignedMla.photoUrl}
                          alt={report.mlaName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        report.mlaName.charAt(0)
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                        MLA
                      </p>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100 leading-tight line-clamp-1">
                        {report.mlaName}
                      </h4>

                      <p className="text-[10px] text-slate-500 dark:text-gray-400 font-medium">
                        {report.constituencyName ?? "Constituency"}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="bg-slate-900 dark:bg-gray-900 border border-transparent dark:border-gray-700 rounded-md p-5 text-white">
              <h3 className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider mb-4">
                Actions
              </h3>

              <div className="space-y-2">
                <button className="w-full py-2.5 bg-green-600 text-white font-bold text-xs rounded-md flex items-center justify-center gap-2 hover:opacity-90 transition-all">
                  <Share2 size={15} /> Share Report
                </button>

                <button className="w-full py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-md transition-all flex items-center justify-center gap-2">
                  <Flag size={15} /> Report Error
                </button>

                <button className="w-full py-2.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 font-bold text-xs rounded-md transition-all flex items-center justify-center gap-2 border border-red-500/20">
                  <AlertTriangle size={15} /> Escalate Issue
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare size={13} /> Comments
                </h3>

                <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500">
                  {comments.length}
                </span>
              </div>

              {comments.length > 0 && (
                <div className="space-y-3 mb-4">
                  {comments.map((c) => {
                    const isPending = c.id.startsWith("temp-");

                    return (
                      <div
                        key={c.id}
                        className={`rounded-md border px-3 py-2.5 ${
                          c.isOfficial
                            ? "border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/40"
                            : isPending
                              ? "border-green-200 dark:border-green-900 bg-green-50/50 dark:bg-green-950/30 opacity-70"
                              : "border-slate-100 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="w-6 h-6 rounded-full bg-green-100 dark:bg-green-950 flex items-center justify-center text-green-700 dark:text-green-300 text-[10px] font-bold overflow-hidden shrink-0">
                            {c.user.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={c.user.photoUrl}
                                alt={c.user.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              c.user.name.charAt(0)
                            )}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-gray-100">
                            {c.user.name}
                          </span>

                          {c.isOfficial && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300 rounded border border-green-200 dark:border-green-900">
                              Official
                            </span>
                          )}

                          {isPending && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300 rounded border border-green-200 dark:border-green-900 animate-pulse">
                              Sending...
                            </span>
                          )}

                          <span className="text-[9px] text-slate-400 dark:text-gray-500">
                            {formatDate(c.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {comments.length === 0 && (
                <p className="text-xs text-slate-400 dark:text-gray-500 mb-4">
                  No comments yet. Be the first.
                </p>
              )}

              {user && (
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    className="flex-1 h-9 bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-900 dark:text-gray-100 rounded-md px-3 text-xs font-medium outline-none focus:border-green-400 transition-colors placeholder:text-slate-400 dark:placeholder:text-gray-500"
                    placeholder="Add a comment..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                  />

                  <button
                    type="submit"
                    disabled={
                      addCommentMutation.isPending || !commentText.trim()
                    }
                    className="w-9 h-9 bg-green-600 text-white rounded-md flex items-center justify-center disabled:opacity-50 disabled:cursor-wait"
                  >
                    <Send
                      size={14}
                      className={
                        addCommentMutation.isPending ? "animate-pulse" : ""
                      }
                    />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
