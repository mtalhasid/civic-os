import { prisma } from "@/lib/prisma";
import { mlaResponseDueAt } from "@/lib/reports/slaConfig";

export const UNRESOLVED_STATUSES = [
  "REPORTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
] as const;

export interface EscalatableReport {
  id: string;
  status: string;
  dueAt: Date | null;
  escalated: boolean;
  mlaName: string | null;
  constituencyName: string | null;
}

interface EscalationActor {
  id: string | null;
  name: string;
  role: string;
}

const SYSTEM_ACTOR: EscalationActor = {
  id: null,
  name: "CivicOS",
  role: "SYSTEM",
};

export async function escalateReport(
  report: EscalatableReport,
  options?: { actor?: EscalationActor | null; reason?: string | null }
): Promise<boolean> {
  const now = new Date();
  const actor = options?.actor ?? SYSTEM_ACTOR;
  const mlaLabel = report.mlaName ?? report.constituencyName ?? "the MLA";

  const result = await prisma.report.updateMany({
    where: { id: report.id, escalated: false },
    data: {
      escalated: true,
      escalatedAt: now,
      mlaDueAt: mlaResponseDueAt(now),
      updatedAt: now,
    },
  });

  if (result.count !== 1) return false;

  const reasonSuffix = options?.reason ? ` ${options.reason}` : "";
  await prisma.issueTimeline.createMany({
    data: [
      {
        issueId: report.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: "ESCALATED",
        note: `Issue escalated to ${mlaLabel}: department deadline missed.${reasonSuffix}`,
      },
      {
        issueId: report.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: "MLA_NOTIFIED",
        note: `${mlaLabel} notified of the escalation.${reasonSuffix}`,
      },
    ],
  });

  return true;
}

export async function escalateIfOverdue(
  report: EscalatableReport
): Promise<boolean> {
  if (report.escalated) return false;
  if (!UNRESOLVED_STATUSES.includes(report.status as never)) return false;
  if (!report.dueAt || report.dueAt.getTime() > Date.now()) return false;
  return escalateReport(report);
}
