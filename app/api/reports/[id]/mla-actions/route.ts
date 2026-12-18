import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import {
  getAllowedActions,
  MLA_ACTIONS,
  type MlaAction,
} from "@/lib/reports/permissions";
import { postAcknowledgmentDueAt } from "@/lib/reports/slaConfig";
import type { TimelineAction } from "@prisma/client";

const ACTION_TIMELINE: Record<MlaAction, TimelineAction> = {
  ACKNOWLEDGE: "MLA_ACKNOWLEDGED",
  FORWARD: "MLA_FORWARDED",
  FOLLOW_UP: "MLA_FOLLOWED_UP",
};

const ACTION_LABEL: Record<MlaAction, string> = {
  ACKNOWLEDGE: "acknowledged",
  FORWARD: "forwarded the report to the department",
  FOLLOW_UP: "followed up on the report",
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireServerSession();
  if (!session?.user?.id) {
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

  let body: {
    action?: unknown;
    note?: unknown;
    evidenceUrl?: unknown;
    photoUrls?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const action = body.action as MlaAction;
  if (!MLA_ACTIONS.includes(action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const note = typeof body.note === "string" ? body.note.trim() : "";
  const evidenceUrl =
    typeof body.evidenceUrl === "string" ? body.evidenceUrl.trim() : "";
  const photoUrls = Array.isArray(body.photoUrls)
    ? body.photoUrls
        .filter((u): u is string => typeof u === "string" && u.startsWith("data:image/"))
        .slice(0, 4)
    : [];

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, role: true, authorityBody: true, mlaId: true },
  });
  if (!dbUser || dbUser.role !== "AUTHORITY" || dbUser.authorityBody !== "MLA") {
    return NextResponse.json(
      { error: "Only MLA authorities can perform this action" },
      { status: 403 }
    );
  }

  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  const allowed = getAllowedActions(dbUser, report);
  if (!allowed.canMlaAction) {
    return NextResponse.json(
      { error: "This report is not assigned to your constituency" },
      { status: 403 }
    );
  }

  const now = new Date();
  const isProactive = !report.escalated;
  const actionText = isProactive
    ? `${ACTION_LABEL[action]} this report proactively.`
    : `${ACTION_LABEL[action]} this escalated report.`;
  const parts = [`${user.name ?? "MLA"} ${actionText}`];
  if (note) parts.push(note);
  if (evidenceUrl) parts.push(`Evidence: ${evidenceUrl}`);
  if (photoUrls.length > 0) parts.push(`${photoUrls.length} photo(s) attached.`);

  const outcome = await prisma.$transaction(async (tx) => {
    let firstAcknowledgment = false;
    if (action === "ACKNOWLEDGE") {
      const claim = await tx.report.updateMany({
        where: { id, mlaAcknowledgedAt: null },
        data: {
          mlaAcknowledgedAt: now,
          dueAt: postAcknowledgmentDueAt(now),
          updatedAt: now,
        },
      });
      firstAcknowledgment = claim.count === 1;
    }

    if (photoUrls.length > 0) {
      await tx.reportImage.createMany({
        data: photoUrls.map((url) => ({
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
        actorName: user.name || "MLA",
        actorRole: "MLA",
        action: ACTION_TIMELINE[action],
        note: parts.join(" "),
      },
    });

    return { report: await tx.report.findUniqueOrThrow({ where: { id } }), firstAcknowledgment };
  });

  return NextResponse.json(outcome);
}
