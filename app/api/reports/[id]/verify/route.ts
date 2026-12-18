
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";
import { awardConfirmedReportReward } from "@/lib/rewards";
import { reopenDueAt } from "@/lib/reports/slaConfig";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireServerSession();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const user = session.user as {
    id: string;
    name?: string | null;
    role?: string;
  };

  if (user.role !== "CITIZEN") {
    return NextResponse.json(
      { error: "Only citizens can verify their reported issues" },
      { status: 403 }
    );
  }

  const { id } = await params;

  let body: { verified?: unknown };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const { verified } = body;

  if (typeof verified !== "boolean") {
    return NextResponse.json(
      { error: "verified must be true or false" },
      { status: 400 }
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const issue = await tx.report.findUnique({
        where: { id },
      });

      if (!issue) {
        return {
          error: "Issue not found",
          status: 404 as const,
        };
      }

      if (issue.createdById !== user.id) {
        return {
          error: "Only the citizen who reported this issue can verify the fix",
          status: 403 as const,
        };
      }

      if (issue.status !== "RESOLVED_PENDING_VERIFICATION") {
        return {
          error: "Issue is not pending verification",
          status: 400 as const,
        };
      }

      const newStatus = verified
        ? "CONFIRMED_FIXED"
        : "REOPENED";

      const noteText = verified
        ? "Fix confirmed by citizen. Issue closed."
        : "Reopened by citizen - fix not confirmed. Issue returned to In Progress.";

      // Conditional update prevents simultaneous verification requests
      // from processing the same report more than once.
      const updateResult = await tx.report.updateMany({
        where: {
          id,
          createdById: user.id,
          status: "RESOLVED_PENDING_VERIFICATION",
        },
        data: {
          status: newStatus,
          citizenVerified: verified,
          dueAt: verified ? undefined : reopenDueAt(new Date()),
          updatedAt: new Date(),
        },
      });

      if (updateResult.count !== 1) {
        return {
          error: "Issue verification has already been processed",
          status: 409 as const,
        };
      }

      const updatedIssue = await tx.report.findUniqueOrThrow({
        where: { id },
      });

      await tx.issueTimeline.create({
        data: {
          issueId: id,
          actorId: user.id,
          actorName: user.name || "Citizen",
          actorRole: "CITIZEN",
          action: verified
            ? "CITIZEN_VERIFIED"
            : "CITIZEN_REOPENED",
          note: noteText,
        },
      });

      const reward = verified
        ? await awardConfirmedReportReward(tx, id)
        : null;

      return {
        report: updatedIssue,
        reward,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      report: result.report,
      reward: result.reward,
    });
  } catch (error) {
    console.error("Citizen verification failed:", error);

    return NextResponse.json(
      { error: "Failed to verify issue. Please try again." },
      { status: 500 }
    );
  }
}
