import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerSession } from "@/lib/auth/server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const session = await requireServerSession();
  const userId = (session?.user as any)?.id ?? null;

  const report = await prisma.report.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, name: true, role: true, photoUrl: true } },
      assignedMla: { select: { id: true, name: true, photoUrl: true, constituency: true, party: true } },
      assignedAuthority: { select: { id: true, name: true, authorityBody: true, photoUrl: true } },
      images: true,
      timeline: {
        orderBy: { createdAt: "asc" },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { id: true, name: true, role: true, photoUrl: true } },
        },
      },
    },
  });

  if (!report) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  
  let userUpvoted = false;
  if (userId) {
    const upvote = await prisma.upvote.findUnique({
      where: { issueId_userId: { issueId: id, userId } },
    });
    userUpvoted = !!upvote;
  }

  return NextResponse.json({ report, userUpvoted });
}
