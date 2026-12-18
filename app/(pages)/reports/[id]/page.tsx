import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { escalateIfOverdue, UNRESOLVED_STATUSES } from "@/lib/reports/escalation";
import { assignReport } from "@/lib/routing/assignReport";
import IssueDetailClient from "@/app/(pages)/reports/_components/IssueDetailClient";
import { PageShell } from "@/components/global/AppSidebar";
import { ChevronLeft, FileText } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const report = await prisma.report.findUnique({ where: { id }, select: { title: true } });
  return { title: report?.title ?? "Report Detail" };
}

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const session = await requireServerSession();
  const userId = (session?.user as any)?.id ?? null;

  const reportInclude = {
    createdBy: { select: { id: true, name: true, role: true, photoUrl: true } },
    assignedMla: { select: { id: true, name: true, photoUrl: true, constituency: true, party: true } },
    assignedAuthority: { select: { id: true, name: true, authorityBody: true, photoUrl: true } },
    images: true,
    timeline: { orderBy: { createdAt: "asc" as const } },
    comments: {
      orderBy: { createdAt: "asc" as const },
      include: { user: { select: { id: true, name: true, role: true, photoUrl: true } } },
    },
  };

  let report = await prisma.report.findUnique({
    where: { id },
    include: reportInclude,
  });

  let dirty = false;

  if (report && (await escalateIfOverdue(report))) {
    dirty = true;
  }

  if (
    report &&
    !report.assignedAuthorityId &&
    UNRESOLVED_STATUSES.includes(report.status as never)
  ) {
    const assignment = await assignReport({
      category: report.category,
      severity: report.severity,
      latitude: report.latitude,
      longitude: report.longitude,
      constituencyName: report.constituencyName,
    });
    if (assignment) {
      await prisma.report.update({
        where: { id },
        data: {
          assignedAuthorityId: assignment.authority.id,
          dueAt: report.dueAt ?? assignment.dueAt,
          assignedWing: assignment.wing,
          assignedZone: assignment.zone,
          routingConfidence: assignment.routingConfidence,
          updatedAt: new Date(),
        },
      });
      await prisma.issueTimeline.create({
        data: {
          issueId: id,
          actorId: null,
          actorName: "CivicOS",
          actorRole: "SYSTEM",
          action: "ASSIGNED",
          note: `Routed to ${assignment.authority.name}.`,
        },
      });
      dirty = true;
    }
  }

  if (report && dirty) {
    report = await prisma.report.findUnique({
      where: { id },
      include: reportInclude,
    });
  }

  if (!report) {
    return (
      <PageShell>
        <div className="flex items-center justify-center min-h-screen p-10">
          <div className="text-center">
            <div className="w-16 h-16 bg-green-50 text-green-600 rounded-md flex items-center justify-center mx-auto mb-6">
              <FileText size={32} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Report not found</h1>
            <Link href="/feed" className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-md text-sm no-underline mt-4">
              <ChevronLeft size={18} /> Back to Feed
            </Link>
          </div>
        </div>
      </PageShell>
    );
  }

  let userUpvoted = false;
  if (userId) {
    const upvote = await prisma.upvote.findUnique({
      where: { issueId_userId: { issueId: id, userId } },
    });
    userUpvoted = !!upvote;
  }

  const serializedReport = {
    ...report,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    escalatedAt: report.escalatedAt?.toISOString() ?? null,
    dueAt: report.dueAt?.toISOString() ?? null,
    mlaInformedAt: report.mlaInformedAt?.toISOString() ?? null,
    mlaDueAt: report.mlaDueAt?.toISOString() ?? null,
    mlaAcknowledgedAt: report.mlaAcknowledgedAt?.toISOString() ?? null,
    images: report.images.map((img: any) => ({ ...img, createdAt: img.createdAt.toISOString() })),
    timeline: report.timeline.map((t: any) => ({ ...t, createdAt: t.createdAt.toISOString() })),
    comments: report.comments.map((c: any) => ({ ...c, createdAt: c.createdAt.toISOString() })),
  };

  return (
    <PageShell>
      <div className="px-8 pt-6">
        <Link
          href="/feed"
          className="inline-flex items-center gap-2 text-gray-400 hover:text-green-600 font-bold text-sm transition-colors no-underline group"
        >
          <ChevronLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
          Back to Feed
        </Link>
      </div>

      <IssueDetailClient
        initialReport={serializedReport as any}
        initialUserUpvoted={userUpvoted}
      />
    </PageShell>
  );
}
