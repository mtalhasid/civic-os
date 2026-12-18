import "dotenv/config";

process.env.DEMO_TIME_SCALE = process.env.DEMO_TIME_SCALE ?? "0.02";

import { PrismaClient } from "@prisma/client";

import { escalateIfOverdue, escalateReport } from "../../lib/reports/escalation";
import {
  departmentDueAt,
  postAcknowledgmentDueAt,
  reopenDueAt,
  demoTimeScale,
} from "../../lib/reports/slaConfig";
import { buildTimeline } from "../../lib/reports/timeline";

const prisma = new PrismaClient();

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

async function printStage(label: string, reportId: string) {
  const report = await prisma.report.findUniqueOrThrow({
    where: { id: reportId },
    include: {
      timeline: { orderBy: { createdAt: "asc" } },
      createdBy: { select: { name: true } },
      assignedMla: { select: { name: true, photoUrl: true, constituency: true } },
      assignedAuthority: { select: { name: true, authorityBody: true } },
    },
  });

  const vm = buildTimeline(
    {
      status: report.status,
      createdAt: report.createdAt.toISOString(),
      updatedAt: report.updatedAt.toISOString(),
      escalated: report.escalated,
      escalatedAt: iso(report.escalatedAt),
      citizenVerified: report.citizenVerified,
      fixPhotoUrl: report.fixPhotoUrl,
      rejectionReason: report.rejectionReason,
      dueAt: iso(report.dueAt),
      mlaInformedAt: iso(report.mlaInformedAt),
      mlaDueAt: iso(report.mlaDueAt),
      mlaAcknowledgedAt: iso(report.mlaAcknowledgedAt),
      reporterName: report.reporterName,
      mlaName: report.mlaName,
      constituencyName: report.constituencyName,
      createdBy: report.createdBy,
      assignedMla: report.assignedMla,
      assignedAuthority: report.assignedAuthority,
    },
    report.timeline.map((t) => ({
      actorName: t.actorName,
      actorRole: t.actorRole,
      action: t.action,
      note: t.note,
      createdAt: t.createdAt.toISOString(),
    })),
    {
      department: report.assignedAuthority,
      mla: report.assignedMla,
    },
    new Date()
  );

  console.log(`\n=== ${label} ===`);
  console.log(
    JSON.stringify(
      {
        status: report.status,
        escalated: report.escalated,
        dueAt: iso(report.dueAt),
        mlaDueAt: iso(report.mlaDueAt),
        mlaAcknowledgedAt: iso(report.mlaAcknowledgedAt),
        clock: vm.clock
          ? {
              kind: vm.clock.kind,
              label: vm.clock.label,
              endsAt: vm.clock.endsAt,
            }
          : null,
        events: vm.events.map((e) => `${e.kind}:${e.occurredAt}`),
      },
      null,
      2
    )
  );
}

async function main() {
  console.log(`DEMO_TIME_SCALE=${demoTimeScale()}`);

  let citizen = await prisma.user.findFirst({
    where: { role: "CITIZEN" },
    select: { id: true, name: true },
  });
  let tempCitizenId: string | null = null;
  if (!citizen) {
    const created = await prisma.user.create({
      data: {
        name: "Simulation Citizen",
        email: `sim-citizen-${Date.now()}@local.test`,
        passwordHash: "",
        role: "CITIZEN",
      },
      select: { id: true, name: true },
    });
    citizen = created;
    tempCitizenId = created.id;
  }

  const backdated = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const report = await prisma.report.create({
    data: {
      title: "Simulation: pothole on main road",
      description: "Escalation simulation report",
      category: "POTHOLES",
      status: "IN_PROGRESS",
      severity: "HIGH",
      areaName: "Simulation Ward",
      createdById: citizen.id,
      reporterName: citizen.name,
      mlaName: "Simulation MLA",
      constituencyName: "Simulation constituency",
      createdAt: backdated,
      updatedAt: backdated,
      dueAt: departmentDueAt(backdated, "HIGH"),
    },
  });

  try {
    await printStage("1. Report created, department deadline already past", report.id);

    const escalated = await escalateIfOverdue(
      await prisma.report.findUniqueOrThrow({ where: { id: report.id } })
    );
    console.log(`\nescalateIfOverdue -> ${escalated}`);
    await printStage("2. Past dueAt, escalated to MLA", report.id);

    const now = new Date();
    await prisma.report.update({
      where: { id: report.id },
      data: {
        mlaAcknowledgedAt: now,
        dueAt: postAcknowledgmentDueAt(now),
        updatedAt: now,
      },
    });
    await prisma.issueTimeline.create({
      data: {
        issueId: report.id,
        actorId: null,
        actorName: "Simulation MLA",
        actorRole: "MLA",
        action: "MLA_ACKNOWLEDGED",
        note: "Simulation MLA acknowledged the escalation.",
      },
    });
    await printStage("3. MLA acknowledged, department clock restarted", report.id);

    const reopenNow = new Date();
    await prisma.report.update({
      where: { id: report.id },
      data: {
        status: "REOPENED",
        dueAt: reopenDueAt(reopenNow),
        updatedAt: reopenNow,
      },
    });
    await prisma.issueTimeline.create({
      data: {
        issueId: report.id,
        actorId: citizen.id,
        actorName: citizen.name,
        actorRole: "CITIZEN",
        action: "CITIZEN_REOPENED",
        note: "Citizen reported the fix was not satisfactory.",
      },
    });
    await printStage("4. Citizen reopened, new reopen deadline", report.id);

    const rejectNow = new Date();
    await prisma.report.update({
      where: { id: report.id },
      data: {
        status: "REJECTED",
        rejectionReason: "Simulation rejection",
        escalated: false,
        escalatedAt: null,
        mlaDueAt: null,
        updatedAt: rejectNow,
      },
    });
    await prisma.issueTimeline.create({
      data: {
        issueId: report.id,
        actorId: null,
        actorName: "Simulation Department",
        actorRole: "AUTHORITY",
        action: "REJECTED",
        note: "Issue rejected. Reason: Simulation rejection",
      },
    });
    await printStage("5. Rejected by department", report.id);

    const disputed = await escalateReport(
      await prisma.report.findUniqueOrThrow({ where: { id: report.id } }),
      {
        actor: { id: citizen.id, name: citizen.name, role: "CITIZEN" },
        reason: "Citizen disputed the rejection; escalated immediately.",
      }
    );
    console.log(`\ndispute escalateReport -> ${disputed}`);
    await printStage("6. Rejection disputed, escalated at once", report.id);
  } finally {
    await prisma.report.delete({ where: { id: report.id } });
    if (tempCitizenId) {
      await prisma.user.delete({ where: { id: tempCitizenId } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
