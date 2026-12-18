export type TimelineActorType = "citizen" | "department" | "mla" | "system";

export interface TimelineActor {
  type: TimelineActorType;
  name: string;
  imageUrl: string | null;
  icon?: string | null;
}

export type TimelineEventKind =
  | "reported"
  | "assigned"
  | "department_accepted"
  | "department_started"
  | "department_note"
  | "mla_proactive"
  | "deadline_missed"
  | "escalated"
  | "mla_notified"
  | "mla_acknowledged"
  | "mla_forwarded"
  | "mla_followed_up"
  | "deadline_restarted"
  | "fixed"
  | "citizen_confirmed"
  | "reopened"
  | "rejected"
  | "rejection_disputed";

export interface TimelineEvent {
  id: string;
  kind: TimelineEventKind;
  occurredAt: string;
  actor: TimelineActor;
  title: string;
  description: string;
  chips: string[];
  photoUrl: string | null;
  accent: "normal" | "mla" | "danger" | "restart";
  terminal: boolean;
}

export interface TimelineConnector {
  id: string;
  fromEventId: string | null;
  toEventId: string | null;
  variant: "normal" | "overdue" | "waiting";
  label: string | null;
  startedAt: string;
  endedAt: string | null;
  clock: TimelineClock | null;
}

export interface TimelineClock {
  kind:
    | "department"
    | "assignment"
    | "mla_response"
    | "citizen_verify"
    | "none";
  label: string;
  startedAt: string | null;
  endsAt: string | null;
  windowMs: number;
}

export interface TimelineStatusSummary {
  sentence: string;
  nextStep: string;
  clock: TimelineClock | null;
}

export interface TimelineEventInput {
  id?: string;
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  note: string | null;
  createdAt: string;
}

export interface TimelineReportInput {
  id?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  escalated: boolean;
  escalatedAt: string | null;
  citizenVerified: boolean | null;
  fixPhotoUrl: string | null;
  rejectionReason: string | null;
  severity?: string | null;
  dueAt?: string | null;
  mlaInformedAt?: string | null;
  mlaDueAt?: string | null;
  mlaAcknowledgedAt?: string | null;
  assignedWing?: string | null;
  assignedZone?: string | null;
  routingConfidence?: string | null;
  reporterName?: string | null;
  mlaName?: string | null;
  constituencyName?: string | null;
  createdBy: { id?: string; name: string; photoUrl?: string | null };
  assignedMla?: {
    id?: string;
    name: string;
    photoUrl: string | null;
    constituency?: string | null;
  } | null;
  assignedAuthority?: {
    id?: string;
    name: string;
    authorityBody?: string | null;
    photoUrl?: string | null;
  } | null;
  citizenPhotoUrl?: string | null;
}

export interface TimelineAuthorities {
  department?: {
    name: string;
    authorityBody?: string | null;
    photoUrl?: string | null;
  } | null;
  mla?: {
    name: string;
    photoUrl?: string | null;
    constituency?: string | null;
  } | null;
}

export interface TimelineViewModel {
  events: TimelineEvent[];
  connectors: TimelineConnector[];
  statusLabel: string;
  statusKey: string;
  reportAgeMs: number;
  clock: TimelineClock | null;
  summary: TimelineStatusSummary;
  reopened: boolean;
  departmentName: string;
  mlaName: string;
  mlaPhotoUrl: string | null;
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const STATUS_LABELS: Record<string, string> = {
  REPORTED: "Reported",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  RESOLVED_PENDING_VERIFICATION: "Awaiting Citizen Verification",
  CONFIRMED_FIXED: "Confirmed Fixed",
  REOPENED: "Reopened",
  REJECTED: "Rejected",
};

const SLA_DAYS: Record<string, number> = {
  CRITICAL: 2,
  HIGH: 5,
  MEDIUM: 7,
  LOW: 14,
};

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function iso(time: number): string {
  return new Date(time).toISOString();
}

function addDays(time: number, days: number): number {
  return time + days * DAY;
}

function departmentWindow(report: TimelineReportInput): number {
  const severity = (report.severity ?? "MEDIUM").toUpperCase();
  return (SLA_DAYS[severity] ?? SLA_DAYS.MEDIUM) * DAY;
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

export function formatClockParts(totalMs: number): {
  d: string;
  h: string;
  m: string;
  s: string;
} {
  const clamped = Math.max(0, Math.floor(totalMs / 1000));
  const d = Math.floor(clamped / 86400);
  const h = Math.floor((clamped % 86400) / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return { d: pad(d), h: pad(h), m: pad(m), s: pad(s) };
}

export function formatDurationShort(totalMs: number): string {
  const abs = Math.abs(totalMs);
  const days = Math.floor(abs / DAY);
  const hours = Math.floor((abs % DAY) / HOUR);
  const minutes = Math.floor((abs % HOUR) / MINUTE);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(minutes, 1)}m`;
}

export function formatExact(isoStr: string): string {
  return new Date(isoStr).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(isoStr: string, nowMs: number): string {
  const then = ms(isoStr);
  if (then === null) return "";
  const diff = nowMs - then;
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? "ago" : "from now";
  if (abs < MINUTE) return diff >= 0 ? "just now" : "in under a minute";
  if (abs < HOUR) return `${Math.floor(abs / MINUTE)}m ${suffix}`;
  if (abs < DAY) return `${Math.floor(abs / HOUR)}h ${suffix}`;
  return `${Math.floor(abs / DAY)}d ${suffix}`;
}

const AUTHORITY_BODY_LOGOS: Record<string, string> = {
  GHMC: "/authorities/ghmc.jpg",
  CMC: "/authorities/cmc.png",
  MMC: "/authorities/mmc.png",
  HMWSSB: "/authorities/hmwssb.jpg",
  TRAFFIC_POLICE: "/authorities/traffic-police.png",
  HYDRAA: "/authorities/hydraa.png",
};

function authorityLogoUrl(
  department:
    | { authorityBody?: string | null; photoUrl?: string | null }
    | null
    | undefined
): string | null {
  if (!department) return null;
  if (department.photoUrl) return department.photoUrl;
  const body = department.authorityBody?.toUpperCase();
  return (body && AUTHORITY_BODY_LOGOS[body]) || null;
}

function authorityIconKey(body?: string | null): string {
  switch (body) {
    case "HMWSSB":
      return "droplets";
    case "HYDRAA":
      return "shield";
    case "TRAFFIC_POLICE":
      return "traffic";
    case "MLA":
      return "landmark";
    default:
      return "building";
  }
}

function eventFromInput(
  input: TimelineEventInput,
  index: number,
  actors: {
    citizen: TimelineActor;
    department: TimelineActor;
    mla: TimelineActor;
    system: TimelineActor;
  },
  report: TimelineReportInput
): TimelineEvent | null {
  const createdAt = ms(input.createdAt);
  if (createdAt === null) return null;
  const action = input.action.toUpperCase();
  const role = input.actorRole.toUpperCase();
  const note = input.note?.trim() || null;
  const id = input.id ?? `${action}-${index}-${createdAt}`;
  const escalatedAt = ms(report.escalatedAt);
  const isProactiveMla =
    role === "MLA" &&
    !report.escalated &&
    (escalatedAt === null || createdAt < escalatedAt);

  if (action === "REPORTED") {
    return {
      id,
      kind: "reported",
      occurredAt: iso(createdAt),
      actor: actors.citizen,
      title: "Issue reported",
      description: note ?? `${actors.citizen.name} submitted this report.`,
      chips: [],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    };
  }

  if (action === "ASSIGNED") {
    return {
      id,
      kind: "assigned",
      occurredAt: iso(createdAt),
      actor: actors.department,
      title: "Assigned to department",
      description: note ?? `Routed to ${actors.department.name}.`,
      chips: ["MLA informed"],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    };
  }

  if (action === "STATUS_CHANGED") {
    const target = note?.match(/status changed to ([^.]+)/i)?.[1];
    if (target?.toUpperCase() === "IN_PROGRESS") {
      return {
        id,
        kind: "department_started",
        occurredAt: iso(createdAt),
        actor: actors.department,
        title: "Department started work",
        description: note ?? "The department started work on the report.",
        chips: [],
        photoUrl: null,
        accent: "normal",
        terminal: false,
      };
    }
    if (target?.toUpperCase() === "ASSIGNED") {
      return {
        id,
        kind: "assigned",
        occurredAt: iso(createdAt),
        actor: actors.department,
        title: "Assigned to department",
        description: note ?? `Routed to ${actors.department.name}.`,
        chips: ["MLA informed"],
        photoUrl: null,
        accent: "normal",
        terminal: false,
      };
    }
    if (target?.toUpperCase() === "RESOLVED_PENDING_VERIFICATION") {
      return {
        id,
        kind: "fixed",
        occurredAt: iso(createdAt),
        actor: actors.department,
        title: "Fixed by department",
        description: note ?? "The department marked the issue as fixed.",
        chips: [],
        photoUrl: report.fixPhotoUrl,
        accent: "normal",
        terminal: false,
      };
    }
    return {
      id,
      kind: "department_note",
      occurredAt: iso(createdAt),
      actor: actors.department,
      title: "Department update",
      description: note ?? "Department status was updated.",
      chips: [],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    };
  }

  if (action === "DEPARTMENT_NOTE" || action === "NOTE_ADDED") {
    return {
      id,
      kind: "department_note",
      occurredAt: iso(createdAt),
      actor: actors.department,
      title: "Department note",
      description: note ?? "The department added an update.",
      chips: [],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    };
  }

  if (action === "FIX_PHOTO_UPLOADED") {
    return {
      id,
      kind: "fixed",
      occurredAt: iso(createdAt),
      actor: actors.department,
      title: "Fixed by department",
      description: note ?? "The department uploaded proof of the completed fix.",
      chips: [],
      photoUrl: report.fixPhotoUrl,
      accent: "normal",
      terminal: false,
    };
  }

  if (action === "CITIZEN_VERIFIED") {
    return {
      id,
      kind: "citizen_confirmed",
      occurredAt: iso(createdAt),
      actor: actors.citizen,
      title: "Citizen confirmed fixed",
      description: note ?? `${actors.citizen.name} confirmed that the issue was fixed.`,
      chips: [],
      photoUrl: report.fixPhotoUrl,
      accent: "normal",
      terminal: true,
    };
  }

  if (action === "CITIZEN_REOPENED" || action === "REOPENED") {
    return {
      id,
      kind: "reopened",
      occurredAt: iso(createdAt),
      actor: actors.citizen,
      title: "Issue reopened",
      description: note ?? `${actors.citizen.name} reported that the fix was not satisfactory.`,
      chips: [],
      photoUrl: null,
      accent: "restart",
      terminal: false,
    };
  }

  if (action === "REJECTED") {
    return {
      id,
      kind: "rejected",
      occurredAt: iso(createdAt),
      actor: actors.department,
      title: "Report rejected",
      description: note ?? report.rejectionReason ?? "The department rejected this report.",
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: true,
    };
  }

  if (action === "REJECTION_DISPUTED") {
    return {
      id,
      kind: "rejection_disputed",
      occurredAt: iso(createdAt),
      actor: actors.citizen,
      title: "Rejection disputed",
      description: note ?? `${actors.citizen.name} disputed the rejection.`,
      chips: [],
      photoUrl: null,
      accent: "restart",
      terminal: false,
    };
  }

  if (action === "ESCALATED") {
    return {
      id,
      kind: "escalated",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "Escalated to MLA",
      description: note ?? `The report was escalated to ${actors.mla.name}.`,
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: false,
    };
  }

  if (action === "MLA_NOTIFIED" || action === "MLA_INFORMED") {
    return {
      id,
      kind: "mla_notified",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA notified",
      description: note ?? `${actors.mla.name} was notified.`,
      chips: [],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action === "MLA_ACKNOWLEDGED" && isProactiveMla) {
    return {
      id,
      kind: "mla_proactive",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA proactive action",
      description: note ?? `${actors.mla.name} proactively acknowledged the report.`,
      chips: ["Proactive"],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action === "MLA_FORWARDED" && isProactiveMla) {
    return {
      id,
      kind: "mla_proactive",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA proactive action",
      description: note ?? `${actors.mla.name} proactively forwarded the report.`,
      chips: ["Proactive"],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action === "MLA_FOLLOWED_UP" && isProactiveMla) {
    return {
      id,
      kind: "mla_proactive",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA proactive action",
      description: note ?? `${actors.mla.name} proactively followed up on the report.`,
      chips: ["Proactive"],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action === "MLA_ACKNOWLEDGED") {
    return {
      id,
      kind: "mla_acknowledged",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA acknowledged",
      description: note ?? `${actors.mla.name} acknowledged the report.`,
      chips: [],
      photoUrl: null,
      accent: "restart",
      terminal: false,
    };
  }

  if (action === "MLA_FORWARDED") {
    return {
      id,
      kind: isProactiveMla ? "mla_proactive" : "mla_forwarded",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: isProactiveMla ? "MLA proactive action" : "MLA forwarded to department",
      description: note ?? `${actors.mla.name} forwarded the report with instructions.`,
      chips: isProactiveMla ? ["Proactive"] : [],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action === "MLA_FOLLOWED_UP") {
    return {
      id,
      kind: isProactiveMla ? "mla_proactive" : "mla_followed_up",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: isProactiveMla ? "MLA proactive action" : "MLA followed up",
      description: note ?? `${actors.mla.name} followed up on the report.`,
      chips: isProactiveMla ? ["Proactive"] : [],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  if (action.startsWith("MLA_") && role === "MLA") {
    return {
      id,
      kind: "mla_proactive",
      occurredAt: iso(createdAt),
      actor: actors.mla,
      title: "MLA proactive action",
      description: note ?? `${actors.mla.name} took action on the report.`,
      chips: ["Proactive"],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    };
  }

  return null;
}

function connectorLabel(overdueMs: number): string {
  const abs = Math.abs(overdueMs);
  const days = Math.floor(abs / DAY);
  const hours = Math.floor((abs % DAY) / HOUR);
  const minutes = Math.floor((abs % HOUR) / MINUTE);
  const duration = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return `Deadline missed by ${duration}`;
}

function clockFor(
  report: TimelineReportInput,
  events: TimelineEvent[],
  nowMs: number
): TimelineClock | null {
  const status = report.status;
  if (status === "CONFIRMED_FIXED") return null;

  if (report.escalated && !report.mlaAcknowledgedAt) {
    const startedAt = report.escalatedAt ?? report.updatedAt;
    const startedMs = ms(startedAt) ?? nowMs;
    const endsAt = report.mlaDueAt ?? iso(addDays(startedMs, 3));
    return {
      kind: "mla_response",
      label: "MLA response clock",
      startedAt,
      endsAt,
      windowMs: Math.max(ms(endsAt)! - startedMs, 0),
    };
  }

  if (status === "REJECTED") return null;

  const fixed = events.find((event) => event.kind === "fixed");
  if (status === "RESOLVED_PENDING_VERIFICATION") {
    const startedAt = fixed?.occurredAt ?? report.updatedAt;
    const startedMs = ms(startedAt) ?? nowMs;
    return {
      kind: "citizen_verify",
      label: "Citizen verification clock",
      startedAt: iso(startedMs),
      endsAt: iso(addDays(startedMs, 7)),
      windowMs: 7 * DAY,
    };
  }

  const assigned = events.find((event) => event.kind === "assigned");
  if (!assigned && status === "REPORTED") {
    const createdMs = ms(report.createdAt) ?? nowMs;
    return {
      kind: "assignment",
      label: "Assignment clock",
      startedAt: report.createdAt,
      endsAt: iso(createdMs + 24 * HOUR),
      windowMs: 24 * HOUR,
    };
  }

  const restart = [...events].reverse().find((event) =>
    ["mla_acknowledged", "reopened"].includes(event.kind)
  );
  const startedAt = restart?.occurredAt ?? report.createdAt;
  const startedMs = ms(startedAt) ?? nowMs;
  const endsAt = report.dueAt ?? iso(addDays(startedMs, departmentWindow(report) / DAY));
  const endsMs = ms(endsAt) ?? addDays(startedMs, departmentWindow(report) / DAY);
  return {
    kind: "department",
    label: restart ? "Department deadline (restarted)" : "Department deadline",
    startedAt,
    endsAt: iso(endsMs),
    windowMs: Math.max(endsMs - startedMs, 0),
  };
}

function statusSummary(
  report: TimelineReportInput,
  events: TimelineEvent[],
  clock: TimelineClock | null,
  departmentName: string,
  mlaName: string
): TimelineStatusSummary {
  const latest = events.at(-1);
  const status = report.status;

  if (status === "CONFIRMED_FIXED") {
    return {
      sentence: "The citizen confirmed that the issue is fixed.",
      nextStep: "No further action is required.",
      clock: null,
    };
  }
  if (status === "REJECTED") {
    return {
      sentence: `${departmentName} rejected the report.`,
      nextStep: report.escalated
        ? `${mlaName} is reviewing the disputed rejection.`
        : "The reporting citizen can dispute the rejection.",
      clock,
    };
  }
  if (status === "RESOLVED_PENDING_VERIFICATION") {
    return {
      sentence: `${departmentName} marked the issue fixed and uploaded proof.`,
      nextStep: "The reporting citizen needs to confirm whether the fix worked.",
      clock,
    };
  }
  if (status === "ASSIGNED") {
    return {
      sentence: `The report is assigned to ${departmentName}.`,
      nextStep: "Waiting for the department to start work.",
      clock,
    };
  }
  if (status === "IN_PROGRESS") {
    return {
      sentence: `${departmentName} is working on the report.`,
      nextStep: report.escalated
        ? `${mlaName} is monitoring the escalation.`
        : "The department needs to complete the work and upload proof.",
      clock,
    };
  }
  if (status === "REOPENED") {
    return {
      sentence: "The citizen reopened the report after reviewing the fix.",
      nextStep: "The department deadline has restarted for another attempt.",
      clock,
    };
  }
  if (report.escalated && !report.mlaAcknowledgedAt) {
    return {
      sentence: `The department deadline was missed and the report was escalated to ${mlaName}.`,
      nextStep: `${mlaName} needs to acknowledge the escalation.`,
      clock,
    };
  }
  if (latest?.kind === "mla_acknowledged") {
    return {
      sentence: `${mlaName} acknowledged the report and restarted the department clock.`,
      nextStep: `${departmentName} needs to complete the work and upload proof.`,
      clock,
    };
  }
  return {
    sentence: "The report is waiting for routing and the first department response.",
    nextStep: "The system needs to assign the report to a responsible department.",
    clock,
  };
}

export function buildTimeline(
  report: TimelineReportInput,
  events: TimelineEventInput[],
  authorities: TimelineAuthorities | undefined,
  now: Date
): TimelineViewModel;
export function buildTimeline(
  report: TimelineReportInput,
  events: TimelineEventInput[],
  now: Date
): TimelineViewModel;
export function buildTimeline(
  report: TimelineReportInput,
  events: TimelineEventInput[],
  authoritiesOrNow: TimelineAuthorities | Date | undefined,
  maybeNow?: Date
): TimelineViewModel {
  const authorities = authoritiesOrNow instanceof Date ? undefined : authoritiesOrNow;
  const now = authoritiesOrNow instanceof Date ? authoritiesOrNow : maybeNow ?? new Date();
  const nowMs = now.getTime();
  const createdMs = ms(report.createdAt) ?? nowMs;

  const departmentSource = authorities?.department ?? report.assignedAuthority ?? null;
  const departmentName =
    departmentSource?.authorityBody === "MLA"
      ? `${departmentSource.name} (MLA Office)`
      : departmentSource?.name ?? "Municipal Corporation";
  const mlaSource = authorities?.mla ?? report.assignedMla ?? null;
  const mlaName = mlaSource?.name ?? report.mlaName ?? report.constituencyName ?? "the MLA";

  const actors = {
    citizen: {
      type: "citizen" as const,
      name: report.reporterName?.trim() || report.createdBy.name || "Citizen",
      imageUrl: report.citizenPhotoUrl ?? report.createdBy.photoUrl ?? null,
    },
    department: {
      type: "department" as const,
      name: departmentName,
      imageUrl: authorityLogoUrl(departmentSource),
      icon: authorityIconKey(departmentSource?.authorityBody),
    },
    mla: {
      type: "mla" as const,
      name: mlaName,
      imageUrl: mlaSource?.photoUrl ?? null,
    },
    system: {
      type: "system" as const,
      name: "CivicOS",
      imageUrl: null,
    },
  };

  const timelineEvents = events
    .map((event, index) => eventFromInput(event, index, actors, report))
    .filter((event): event is TimelineEvent => event !== null)
    .sort((a, b) => ms(a.occurredAt)! - ms(b.occurredAt)!);

  const assignment = timelineEvents.find((event) => event.kind === "assigned");
  const departmentStart = timelineEvents.find((event) =>
    ["department_accepted", "department_started", "department_note", "fixed"].includes(event.kind)
  );
  const fixed = timelineEvents.find((event) => event.kind === "fixed");
  const verified = timelineEvents.find((event) => event.kind === "citizen_confirmed");
  const reopened = timelineEvents.find((event) => event.kind === "reopened");
  const rejected = timelineEvents.find((event) => event.kind === "rejected");
  const disputed = timelineEvents.find((event) => event.kind === "rejection_disputed");
  const escalated = timelineEvents.find((event) => event.kind === "escalated");
  const notified = timelineEvents.find((event) => event.kind === "mla_notified");
  const acknowledged = timelineEvents.find((event) => event.kind === "mla_acknowledged");

  const hasEscalation = report.escalated || !!report.escalatedAt || !!escalated;
  const unresolved = !["CONFIRMED_FIXED", "REJECTED"].includes(report.status);
  const firstDepartmentDeadline = ms(report.dueAt) ?? addDays(createdMs, departmentWindow(report) / DAY);
  const departmentActedByDue = timelineEvents.some((event) =>
    ["department_accepted", "department_started", "department_note", "fixed"].includes(event.kind) &&
    (ms(event.occurredAt) ?? Infinity) <= firstDepartmentDeadline
  );
  const deadlineMissed =
    unresolved &&
    nowMs >= firstDepartmentDeadline &&
    (hasEscalation || !departmentActedByDue)
      ? firstDepartmentDeadline
      : null;

  if (deadlineMissed !== null) {
    timelineEvents.push({
      id: "derived-deadline-missed",
      kind: "deadline_missed",
      occurredAt: iso(deadlineMissed),
      actor: actors.department,
      title: "Department deadline missed",
      description: `${departmentName} did not respond before the department deadline.`,
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: false,
    });
  }

  const escalatedAt = ms(report.escalatedAt) ?? ms(escalated?.occurredAt) ?? null;
  if (hasEscalation && escalatedAt !== null && !escalated) {
    timelineEvents.push({
      id: "derived-escalated",
      kind: "escalated",
      occurredAt: iso(escalatedAt),
      actor: actors.mla,
      title: "Escalated to MLA",
      description: `The report was escalated to ${mlaName}.`,
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: false,
    });
  }

  if (hasEscalation && !notified) {
    const notifiedAt = escalatedAt ?? nowMs;
    timelineEvents.push({
      id: "derived-mla-notified",
      kind: "mla_notified",
      occurredAt: iso(notifiedAt),
      actor: actors.mla,
      title: "MLA notified",
      description: `${mlaName} was notified of the escalation.`,
      chips: [],
      photoUrl: null,
      accent: "mla",
      terminal: false,
    });
  }

  const restartEvents = [acknowledged, reopened].filter(Boolean) as TimelineEvent[];
  for (const restart of restartEvents) {
    timelineEvents.push({
      id: `${restart.id}-deadline-restarted`,
      kind: "deadline_restarted",
      occurredAt: restart.occurredAt,
      actor: actors.department,
      title: "Deadline restarted",
      description: "A new department deadline is now running.",
      chips: [],
      photoUrl: null,
      accent: "restart",
      terminal: false,
    });
  }

  if (report.status === "ASSIGNED" && !assignment) {
    timelineEvents.push({
      id: "derived-assigned",
      kind: "assigned",
      occurredAt: report.updatedAt,
      actor: actors.department,
      title: "Assigned to department",
      description: `Routed to ${departmentName}.`,
      chips: ["MLA informed"],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    });
  }

  if (report.status === "IN_PROGRESS" && !departmentStart) {
    timelineEvents.push({
      id: "derived-department-started",
      kind: "department_started",
      occurredAt: report.updatedAt,
      actor: actors.department,
      title: "Department started work",
      description: `${departmentName} started work on the report.`,
      chips: [],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    });
  }

  if (["RESOLVED_PENDING_VERIFICATION", "CONFIRMED_FIXED", "REOPENED"].includes(report.status) && !fixed) {
    timelineEvents.push({
      id: "derived-fixed",
      kind: "fixed",
      occurredAt: report.updatedAt,
      actor: actors.department,
      title: "Fixed by department",
      description: `${departmentName} uploaded proof of the completed fix.`,
      chips: [],
      photoUrl: report.fixPhotoUrl,
      accent: "normal",
      terminal: false,
    });
  }

  if (report.status === "CONFIRMED_FIXED" && !verified) {
    timelineEvents.push({
      id: "derived-citizen-confirmed",
      kind: "citizen_confirmed",
      occurredAt: report.updatedAt,
      actor: actors.citizen,
      title: "Citizen confirmed fixed",
      description: `${actors.citizen.name} confirmed that the issue was fixed.`,
      chips: [],
      photoUrl: report.fixPhotoUrl,
      accent: "normal",
      terminal: true,
    });
  }

  if (report.status === "REOPENED" && !reopened) {
    timelineEvents.push({
      id: "derived-reopened",
      kind: "reopened",
      occurredAt: report.updatedAt,
      actor: actors.citizen,
      title: "Issue reopened",
      description: `${actors.citizen.name} reported that the fix was not satisfactory.`,
      chips: [],
      photoUrl: null,
      accent: "restart",
      terminal: false,
    });
  }

  if (report.status === "REJECTED" && !rejected) {
    timelineEvents.push({
      id: "derived-rejected",
      kind: "rejected",
      occurredAt: report.updatedAt,
      actor: actors.department,
      title: "Report rejected",
      description: report.rejectionReason ?? "The department rejected this report.",
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: true,
    });
  }

  if (disputed && !timelineEvents.some((event) => event.kind === "escalated")) {
    timelineEvents.push({
      id: "derived-dispute-escalated",
      kind: "escalated",
      occurredAt: disputed.occurredAt,
      actor: actors.mla,
      title: "Escalated to MLA",
      description: `The rejection was disputed and sent to ${mlaName}.`,
      chips: [],
      photoUrl: null,
      accent: "danger",
      terminal: false,
    });
  }

  timelineEvents.sort((a, b) => ms(a.occurredAt)! - ms(b.occurredAt)!);

  const hasReported = timelineEvents.some((event) => event.kind === "reported");
  if (!hasReported) {
    timelineEvents.unshift({
      id: "derived-reported",
      kind: "reported",
      occurredAt: report.createdAt,
      actor: actors.citizen,
      title: "Issue reported",
      description: `${actors.citizen.name} submitted this report.`,
      chips: [],
      photoUrl: null,
      accent: "normal",
      terminal: false,
    });
  }

  const deduped: TimelineEvent[] = [];
  for (const event of timelineEvents) {
    const previous = deduped[deduped.length - 1];
    const sameSlot =
      previous &&
      previous.kind === event.kind &&
      Math.abs(ms(previous.occurredAt)! - ms(event.occurredAt)!) < MINUTE;
    if (!sameSlot) deduped.push(event);
  }
  timelineEvents.splice(0, timelineEvents.length, ...deduped);

  const clock = clockFor(report, timelineEvents, nowMs);
  const summary = statusSummary(report, timelineEvents, clock, departmentName, mlaName);

  const connectors: TimelineConnector[] = [];
  const departmentKinds = new Set([
    "department_accepted",
    "department_started",
    "department_note",
    "fixed",
  ]);
  for (let index = 0; index < timelineEvents.length; index += 1) {
    const current = timelineEvents[index];
    const previous = timelineEvents[index - 1] ?? null;
    const start = previous ? ms(previous.occurredAt)! : ms(current.occurredAt)!;
    const end = ms(current.occurredAt)!;

    let phaseDue: number | null = null;
    if (
      current.kind === "deadline_missed" ||
      current.kind === "escalated" ||
      current.kind === "mla_notified"
    ) {
      phaseDue = firstDepartmentDeadline;
    } else if (departmentKinds.has(current.kind)) {
      const restart = [...timelineEvents]
        .slice(0, index)
        .reverse()
        .find((event) =>
          ["mla_acknowledged", "reopened", "deadline_restarted"].includes(event.kind)
        );
      phaseDue = restart
        ? (ms(restart.occurredAt) ?? createdMs) + departmentWindow(report)
        : firstDepartmentDeadline;
    }
    const overdue = phaseDue !== null && end > phaseDue ? end - phaseDue : 0;
    connectors.push({
      id: `connector-${current.id}`,
      fromEventId: previous?.id ?? null,
      toEventId: current.id,
      variant: overdue > 0 ? "overdue" : "normal",
      label: overdue > 0 ? connectorLabel(overdue) : null,
      startedAt: iso(start),
      endedAt: iso(end),
      clock: null,
    });
  }

  const lastEvent = timelineEvents.at(-1);
  if (clock?.endsAt && lastEvent) {
    connectors.push({
      id: "waiting-connector",
      fromEventId: lastEvent.id,
      toEventId: null,
      variant: "waiting",
      label: clock.label,
      startedAt: lastEvent.occurredAt,
      endedAt: null,
      clock,
    });
  }

  return {
    events: timelineEvents,
    connectors,
    statusLabel: STATUS_LABELS[report.status] ?? report.status,
    statusKey: report.status,
    reportAgeMs: Math.max(nowMs - createdMs, 0),
    clock,
    summary,
    reopened: report.status === "REOPENED" || !!reopened,
    departmentName,
    mlaName,
    mlaPhotoUrl: mlaSource?.photoUrl ?? null,
  };
}
