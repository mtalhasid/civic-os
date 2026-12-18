import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { escalateReport } from "@/lib/reports/escalation";

export async function POST(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { id: string; name?: string | null; role?: string };
  const { id } = await params;

  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  if (report.createdById !== user.id) {
    return NextResponse.json(
      { error: "Only the reporting citizen can dispute a rejection" },
      { status: 403 }
    );
  }

  if (report.status !== "REJECTED") {
    return NextResponse.json(
      { error: "Only rejected reports can be disputed" },
      { status: 400 }
    );
  }

  const escalated = await escalateReport(report, {
    actor: { id: user.id, name: user.name || "Citizen", role: "CITIZEN" },
    reason: "Citizen disputed the rejection; escalated immediately.",
  });

  if (!escalated) {
    return NextResponse.json(
      { error: "This report has already been escalated" },
      { status: 409 }
    );
  }

  await prisma.issueTimeline.create({
    data: {
      issueId: id,
      actorId: user.id,
      actorName: user.name || "Citizen",
      actorRole: "CITIZEN",
      action: "REJECTION_DISPUTED",
      note: "Citizen disputed the rejection.",
    },
  });

  const updated = await prisma.report.findUniqueOrThrow({ where: { id } });
  return NextResponse.json({ report: updated });
}
