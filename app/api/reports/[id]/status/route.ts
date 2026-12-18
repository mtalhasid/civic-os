import { NextResponse } from "next/server";
import type { Prisma, ReportStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { getAllowedActions } from "@/lib/reports/permissions";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user;

  
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, role: true, authorityBody: true, mlaId: true },
  });
  const validActorId = dbUser ? user.id : null;

  
  if (user.role !== "AUTHORITY") {
    return NextResponse.json(
      { error: "Only authorities can update issue status" },
      { status: 403 }
    );
  }

  const { id } = await params;
  const body = await req.json();
  const { status: newStatus, note, fixPhotoUrl, rejectionReason, workPhotoUrls } = body;

  if (!newStatus) {
    return NextResponse.json({ error: "Status is required" }, { status: 400 });
  }

  
  const issue = await prisma.report.findUnique({ where: { id } });
  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  if (dbUser?.authorityBody === "MLA") {
    return NextResponse.json(
      { error: "MLAs cannot change report status" },
      { status: 403 }
    );
  }

  const allowedActions = getAllowedActions(dbUser, issue);
  if (!allowedActions.canUpdateStatus) {
    return NextResponse.json(
      { error: "You are not assigned to this report" },
      { status: 403 }
    );
  }

  
  const allowed = allowedActions.statusTransitions;
  if (!allowed.includes(newStatus)) {
    return NextResponse.json(
      { error: `Cannot transition from ${issue.status} to ${newStatus}` },
      { status: 400 }
    );
  }

  
  if (newStatus === "RESOLVED_PENDING_VERIFICATION" && !fixPhotoUrl) {
    return NextResponse.json(
      { error: "Fix photo is required when marking as resolved" },
      { status: 400 }
    );
  }

  
  if (newStatus === "REJECTED" && (!rejectionReason || !rejectionReason.trim())) {
    return NextResponse.json(
      { error: "Rejection reason is required" },
      { status: 400 }
    );
  }

  const photoUrls = Array.isArray(workPhotoUrls)
    ? workPhotoUrls
        .filter((u: unknown) => typeof u === "string" && u.startsWith("data:image/"))
        .slice(0, 4)
    : [];

  
  const updateData: Prisma.ReportUncheckedUpdateInput = {
    status: newStatus as ReportStatus,
    updatedAt: new Date(),
  };

  if (newStatus === "RESOLVED_PENDING_VERIFICATION") {
    updateData.fixPhotoUrl = fixPhotoUrl;
  }

  if (newStatus === "REJECTED") {
    updateData.rejectionReason = rejectionReason.trim();
  }

  
  if (newStatus === "ASSIGNED" || issue.status === "REPORTED") {
    updateData.assignedAuthorityId = validActorId;
  }

  
  const [updatedIssue] = await prisma.$transaction([
    prisma.report.update({
      where: { id },
      data: updateData,
    }),
    ...(photoUrls.length > 0
      ? [
          prisma.reportImage.createMany({
            data: photoUrls.map((url: string) => ({
              reportId: id,
              url,
              isMain: false,
            })),
          }),
        ]
      : []),
    prisma.issueTimeline.create({
      data: {
        issueId: id,
        actorId: validActorId,
        actorName: user.name || "Authority",
        actorRole: "AUTHORITY",
        action: newStatus === "REJECTED" ? "REJECTED" : "STATUS_CHANGED",
        note:
          newStatus === "REJECTED"
            ? `Issue rejected. Reason: ${rejectionReason.trim()}`
            : newStatus === "RESOLVED_PENDING_VERIFICATION"
            ? `Marked as Resolved. Fix photo uploaded as proof of work. Awaiting citizen approval.${
                note ? " Note: " + note : ""
              }`
            : `Status changed to ${newStatus.replace(/_/g, " ")}.${
                note ? " Note: " + note : ""
              }${photoUrls.length > 0 ? ` ${photoUrls.length} work photo(s) attached.` : ""}`,
      },
    }),
  ]);

  return NextResponse.json({ report: updatedIssue });
}
