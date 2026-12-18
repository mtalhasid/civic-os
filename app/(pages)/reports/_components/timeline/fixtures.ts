import type {
  TimelineAuthorities,
  TimelineEventInput,
  TimelineReportInput,
} from "@/lib/reports/timeline";
import type { NextStepReport } from "./NextStepPanel";

export interface TimelineFixture {
  id: string;
  title: string;
  report: NextStepReport;
  events: TimelineEventInput[];
  authorities: TimelineAuthorities;
}

const HOUR = 3_600_000;
const DAY = 86_400_000;

function ago(msAgo: number): string {
  return new Date(Date.now() - msAgo).toISOString();
}

function ahead(msAhead: number): string {
  return new Date(Date.now() + msAhead).toISOString();
}

const CITIZEN_ID = "fixture-citizen";
const DEPARTMENT_ID = "fixture-department";
const MLA_ID = "fixture-mla";

const baseReport: TimelineReportInput & {
  id: string;
  createdById: string;
  assignedAuthorityId: string | null;
  assignedMlaId: string | null;
  severity: string;
} = {
  id: "fixture-report",
  status: "REPORTED",
  createdAt: ago(3 * HOUR),
  updatedAt: ago(3 * HOUR),
  escalated: false,
  escalatedAt: null,
  citizenVerified: null,
  fixPhotoUrl: null,
  rejectionReason: null,
  severity: "MEDIUM",
  dueAt: null,
  mlaInformedAt: null,
  mlaDueAt: null,
  mlaAcknowledgedAt: null,
  reporterName: "Talha Ahmed",
  mlaName: "Ravi Kumar",
  constituencyName: "Serilingampally",
  createdBy: { id: CITIZEN_ID, name: "Talha Ahmed" },
  createdById: CITIZEN_ID,
  assignedMla: {
    id: MLA_ID,
    name: "Ravi Kumar",
    photoUrl: null,
    constituency: "Serilingampally",
  },
  assignedMlaId: MLA_ID,
  assignedAuthority: null,
  assignedAuthorityId: null,
  citizenPhotoUrl: null,
};

const authorities: TimelineAuthorities = {
  department: { name: "GHMC Roads Wing", authorityBody: "GHMC" },
  mla: {
    name: "Ravi Kumar",
    photoUrl: null,
    constituency: "Serilingampally",
  },
};

const department = { name: "GHMC Roads Wing", authorityBody: "GHMC" };

function ev(
  action: string,
  actorRole: string,
  actorName: string,
  createdAt: string,
  note: string | null = null
): TimelineEventInput {
  return {
    action,
    actorRole,
    actorName,
    note,
    createdAt,
  };
}

function report(overrides: Partial<typeof baseReport>): NextStepReport {
  return { ...baseReport, ...overrides } as NextStepReport;
}

export function buildFixtures(): TimelineFixture[] {
  const normalPath: TimelineFixture = {
    id: "normal-path",
    title: "Normal path",
    report: report({
      id: "fixture-normal",
      status: "CONFIRMED_FIXED",
      createdAt: ago(6 * DAY),
      updatedAt: ago(4 * DAY),
      citizenVerified: true,
      fixPhotoUrl: "/reports/after_fix_1.png",
      dueAt: null,
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(6 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(6 * DAY - 2 * HOUR), "Routed to GHMC Roads Wing."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(5 * DAY), "Status changed to IN_PROGRESS."),
      ev("FIX_PHOTO_UPLOADED", "AUTHORITY", "R. Sharma", ago(4 * DAY + 3 * HOUR), "Fix photo uploaded as proof of work."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(4 * DAY + 3 * HOUR), "Status changed to RESOLVED_PENDING_VERIFICATION."),
      ev("CITIZEN_VERIFIED", "CITIZEN", "Talha Ahmed", ago(4 * DAY), "Fix confirmed by citizen. Issue closed."),
    ],
    authorities,
  };

  const waitingNoResponse: TimelineFixture = {
    id: "waiting-no-response",
    title: "Waiting with no response",
    report: report({
      id: "fixture-waiting",
      status: "ASSIGNED",
      createdAt: ago(2 * DAY),
      updatedAt: ago(2 * DAY - 20 * HOUR),
      dueAt: ahead(5 * DAY),
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(2 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(2 * DAY - 20 * HOUR), "Routed to GHMC Roads Wing."),
    ],
    authorities,
  };

  const deadlineMissedEscalated: TimelineFixture = {
    id: "deadline-missed-escalated",
    title: "Deadline missed and escalated",
    report: report({
      id: "fixture-escalated",
      status: "IN_PROGRESS",
      createdAt: ago(12 * DAY),
      updatedAt: ago(4 * DAY),
      escalated: true,
      escalatedAt: ago(5 * DAY - 4 * HOUR),
      mlaDueAt: ago(2 * DAY - 4 * HOUR),
      dueAt: ago(5 * DAY),
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(12 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(12 * DAY - 22 * HOUR), "Routed to GHMC Roads Wing."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(11 * DAY), "Status changed to IN_PROGRESS."),
    ],
    authorities,
  };

  const mlaProactive: TimelineFixture = {
    id: "mla-proactive",
    title: "MLA proactive",
    report: report({
      id: "fixture-proactive",
      status: "ASSIGNED",
      createdAt: ago(4 * DAY),
      updatedAt: ago(2 * DAY),
      dueAt: ahead(3 * DAY),
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(4 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(4 * DAY - 18 * HOUR), "Routed to GHMC Roads Wing."),
      ev("MLA_FOLLOWED_UP", "MLA", "Ravi Kumar", ago(2 * DAY), "Ravi Kumar proactively followed up on the report and asked the department for an update."),
    ],
    authorities,
  };

  const mlaAcknowledgedFixed: TimelineFixture = {
    id: "mla-acknowledged-fixed",
    title: "MLA acknowledged then department fixes",
    report: report({
      id: "fixture-ack-fixed",
      status: "RESOLVED_PENDING_VERIFICATION",
      createdAt: ago(10 * DAY),
      updatedAt: ago(DAY),
      escalated: true,
      escalatedAt: ago(6 * DAY),
      mlaAcknowledgedAt: ago(5 * DAY),
      dueAt: ahead(2 * DAY),
      fixPhotoUrl: "/reports/before.webp",
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(10 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(10 * DAY - 20 * HOUR), "Routed to GHMC Roads Wing."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(9 * DAY), "Status changed to IN_PROGRESS."),
      ev("ESCALATED", "SYSTEM", "CivicOS", ago(6 * DAY), "Issue escalated to Ravi Kumar: department deadline missed."),
      ev("MLA_NOTIFIED", "SYSTEM", "CivicOS", ago(6 * DAY), "Ravi Kumar notified of the escalation."),
      ev("MLA_ACKNOWLEDGED", "MLA", "Ravi Kumar", ago(5 * DAY), "Ravi Kumar acknowledged the escalation and directed the department to expedite."),
      ev("FIX_PHOTO_UPLOADED", "AUTHORITY", "R. Sharma", ago(DAY), "Fix photo uploaded as proof of work."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(DAY), "Status changed to RESOLVED_PENDING_VERIFICATION."),
    ],
    authorities,
  };

  const reopened: TimelineFixture = {
    id: "reopened",
    title: "Reopened",
    report: report({
      id: "fixture-reopened",
      status: "REOPENED",
      createdAt: ago(9 * DAY),
      updatedAt: ago(2 * DAY),
      citizenVerified: false,
      fixPhotoUrl: "/reports/after_fix_2.png",
      dueAt: ahead(DAY),
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(9 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(9 * DAY - 16 * HOUR), "Routed to GHMC Roads Wing."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(8 * DAY), "Status changed to IN_PROGRESS."),
      ev("FIX_PHOTO_UPLOADED", "AUTHORITY", "R. Sharma", ago(5 * DAY), "Fix photo uploaded as proof of work."),
      ev("STATUS_CHANGED", "AUTHORITY", "R. Sharma", ago(5 * DAY), "Status changed to RESOLVED_PENDING_VERIFICATION."),
      ev("CITIZEN_REOPENED", "CITIZEN", "Talha Ahmed", ago(4 * DAY), "Reopened by citizen - fix not confirmed. Issue returned to In Progress."),
    ],
    authorities,
  };

  const rejectedDisputed: TimelineFixture = {
    id: "rejected-disputed",
    title: "Rejected and disputed",
    report: report({
      id: "fixture-disputed",
      status: "REJECTED",
      createdAt: ago(5 * DAY),
      updatedAt: ago(DAY),
      rejectionReason: "Duplicate of an existing report already under resolution.",
      escalated: true,
      escalatedAt: ago(2 * DAY),
      mlaDueAt: ahead(1 * DAY),
      assignedAuthority: department,
      assignedAuthorityId: DEPARTMENT_ID,
    }),
    events: [
      ev("REPORTED", "CITIZEN", "Talha Ahmed", ago(5 * DAY)),
      ev("ASSIGNED", "SYSTEM", "CivicOS", ago(5 * DAY - 20 * HOUR), "Routed to GHMC Roads Wing."),
      ev("REJECTED", "AUTHORITY", "R. Sharma", ago(3 * DAY), "Issue rejected. Reason: Duplicate of an existing report already under resolution."),
      ev("REJECTION_DISPUTED", "CITIZEN", "Talha Ahmed", ago(2 * DAY + HOUR), "Citizen disputed the rejection."),
      ev("ESCALATED", "CITIZEN", "Talha Ahmed", ago(2 * DAY), "Issue escalated to Ravi Kumar: Citizen disputed the rejection; escalated immediately."),
      ev("MLA_NOTIFIED", "CITIZEN", "Talha Ahmed", ago(2 * DAY), "Ravi Kumar notified of the escalation."),
    ],
    authorities,
  };

  return [
    normalPath,
    waitingNoResponse,
    deadlineMissedEscalated,
    mlaProactive,
    mlaAcknowledgedFixed,
    reopened,
    rejectedDisputed,
  ];
}
