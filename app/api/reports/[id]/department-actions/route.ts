import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { getAllowedActions } from "@/lib/reports/permissions";

const DEPARTMENT_ACTIONS = [
  "NOTE",
  "START_WORK",
  "UPLOAD_FIX_PHOTO",
  "MARK_FIXED",
  "REJECT",
] as const;

type DepartmentAction = (typeof DEPARTMENT_ACTIONS)[number];

function isImageDataUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("data:image/");
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as {
    id: string;
    name?: string | null;
    role?: string;
    authorityBody?: string | null;
    mlaId?: string | null;
  };

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const action = body?.action as DepartmentAction | undefined;

  if (!action || !DEPARTMENT_ACTIONS.includes(action)) {
    return NextResponse.json({ error: "Invalid department action" }, { status: 400 });
  }

  const note = typeof body?.note === "string" ? body.note.trim() : "";
  const photoUrl = isImageDataUrl(body?.photoUrl) ? body.photoUrl : null;
  const rejectionReason =
    typeof body?.rejectionReason === "string" ? body.rejectionReason.trim() : "";

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, role: true, authorityBody: true, mlaId: true },
  });

  if (!dbUser || dbUser.role !== "AUTHORITY" || dbUser.authorityBody === "MLA") {
    return NextResponse.json(
      { error: "Only assigned departments can perform this action" },
      { status: 403 }
    );
  }

  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  const allowed = getAllowedActions(dbUser, report);
  if (!allowed.isDepartmentAssigned) {
    return NextResponse.json(
      { error: "This report is not assigned to your department" },
      { status: 403 }
    );
  }

  const unresolved = !["CONFIRMED_FIXED", "REJECTED"].includes(report.status);
  if (!unresolved) {
    return NextResponse.json(
      { error: "This report is already closed" },
      { status: 400 }
    );
  }

  const now = new Date();
  let status = report.status;
  let timelineAction:
    | "DEPARTMENT_NOTE"
    | "STATUS_CHANGED"
    | "FIX_PHOTO_UPLOADED"
    | "REJECTED";
  let timelineNote = note;
  const updateData: Record<string, unknown> = { updatedAt: now };

  if (action === "NOTE") {
    if (!note) {
      return NextResponse.json({ error: "A note is required" }, { status: 400 });
    }
    timelineAction = "DEPARTMENT_NOTE";
    timelineNote = note;
  } else if (action === "START_WORK") {
    if (!["ASSIGNED", "REOPENED"].includes(report.status)) {
      return NextResponse.json(
        { error: "The department cannot start work in the current state" },
        { status: 400 }
      );
    }
    status = "IN_PROGRESS";
    updateData.status = status;
    timelineAction = "STATUS_CHANGED";
    timelineNote = note || "Department started work on the report.";
  } else if (action === "UPLOAD_FIX_PHOTO") {
    if (!photoUrl) {
      return NextResponse.json({ error: "A fix photo is required" }, { status: 400 });
    }
    timelineAction = "FIX_PHOTO_UPLOADED";
    timelineNote = note || "Fix photo uploaded as proof of work.";
  } else if (action === "MARK_FIXED") {
    if (!["ASSIGNED", "IN_PROGRESS", "REOPENED"].includes(report.status)) {
      return NextResponse.json(
        { error: "The report cannot be marked fixed in the current state" },
        { status: 400 }
      );
    }
    if (!photoUrl) {
      return NextResponse.json({ error: "A fix photo is required" }, { status: 400 });
    }
    status = "RESOLVED_PENDING_VERIFICATION";
    updateData.status = status;
    updateData.fixPhotoUrl = photoUrl;
    timelineAction = "FIX_PHOTO_UPLOADED";
    timelineNote = note || "Issue marked fixed. Awaiting citizen verification.";
  } else {
    if (!["ASSIGNED", "IN_PROGRESS", "REOPENED"].includes(report.status)) {
      return NextResponse.json(
        { error: "The report cannot be rejected in the current state" },
        { status: 400 }
      );
    }
    if (!rejectionReason) {
      return NextResponse.json({ error: "A rejection reason is required" }, { status: 400 });
    }
    status = "REJECTED";
    updateData.status = status;
    updateData.rejectionReason = rejectionReason;
    timelineAction = "REJECTED";
    timelineNote = note || `Issue rejected. Reason: ${rejectionReason}`;
  }

  const photoUrls =
    action === "UPLOAD_FIX_PHOTO" || action === "MARK_FIXED"
      ? [photoUrl!]
      : Array.isArray(body?.workPhotoUrls)
        ? body.workPhotoUrls
            .filter(isImageDataUrl)
            .slice(0, 4)
        : [];

  const updated = await prisma.$transaction(async (tx) => {
    const reportUpdate = await tx.report.update({
      where: { id },
      data: updateData,
    });

    if (photoUrls.length > 0) {
      await tx.reportImage.createMany({
        data: photoUrls.map((url: string) => ({
          reportId: id,
          url,
          isMain: false,
        })),
      });
    }

    await tx.issueTimeline.create({
      data: {
        issueId: id,
        actorId: dbUser.id,
        actorName: user.name || "Department",
        actorRole: "AUTHORITY",
        action: timelineAction,
        note: timelineNote,
      },
    });

    return reportUpdate;
  });

  return NextResponse.json({ report: { ...updated, status } });
}
