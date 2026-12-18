export const AUTHORITY_TRANSITIONS: Record<string, string[]> = {
  REPORTED: ["ASSIGNED", "REJECTED"],
  ASSIGNED: ["IN_PROGRESS", "RESOLVED_PENDING_VERIFICATION", "REJECTED"],
  IN_PROGRESS: ["RESOLVED_PENDING_VERIFICATION", "REJECTED"],
  RESOLVED_PENDING_VERIFICATION: [],
  CONFIRMED_FIXED: [],
  REOPENED: ["IN_PROGRESS", "REJECTED"],
  REJECTED: [],
};

export const MLA_ACTIONS = ["ACKNOWLEDGE", "FORWARD", "FOLLOW_UP"] as const;
export type MlaAction = (typeof MLA_ACTIONS)[number];

export const CITIZEN_ACTIONS = ["CONFIRM_FIXED", "NOT_FIXED", "DISPUTE_REJECTION"] as const;
export type CitizenAction = (typeof CITIZEN_ACTIONS)[number];

export const DEPARTMENT_ACTIONS = [
  "NOTE",
  "START_WORK",
  "UPLOAD_FIX_PHOTO",
  "MARK_FIXED",
  "REJECT",
] as const;
export type DepartmentAction = (typeof DEPARTMENT_ACTIONS)[number];

export interface PermissionActor {
  id: string;
  role: string;
  authorityBody?: string | null;
  mlaId?: string | null;
}

export interface PermissionReport {
  id?: string;
  status: string;
  createdById?: string | null;
  assignedAuthorityId: string | null;
  assignedMlaId: string | null;
  escalated: boolean;
}

export interface AllowedActions {
  canUpdateStatus: boolean;
  statusTransitions: string[];
  canMlaAction: boolean;
  canDepartmentAction: boolean;
  departmentActions: DepartmentAction[];
  canCitizenAction: boolean;
  citizenActions: CitizenAction[];
  isDepartmentAssigned: boolean;
  isMlaAssigned: boolean;
  isReporter: boolean;
}

export function getAllowedActions(
  actor: PermissionActor | null | undefined,
  report: PermissionReport
): AllowedActions {
  const none: AllowedActions = {
    canUpdateStatus: false,
    statusTransitions: [],
    canMlaAction: false,
    canDepartmentAction: false,
    departmentActions: [],
    canCitizenAction: false,
    citizenActions: [],
    isDepartmentAssigned: false,
    isMlaAssigned: false,
    isReporter: false,
  };

  const isReporter =
    !!actor?.id && !!report.createdById && actor.id === report.createdById;
  const citizenActions: CitizenAction[] = [];
  if (isReporter && actor?.role === "CITIZEN") {
    if (report.status === "RESOLVED_PENDING_VERIFICATION") {
      citizenActions.push("CONFIRM_FIXED", "NOT_FIXED");
    }
    if (report.status === "REJECTED" && !report.escalated) {
      citizenActions.push("DISPUTE_REJECTION");
    }
  }

  if (!actor) {
    return { ...none, isReporter, citizenActions };
  }

  if (actor.role === "CITIZEN") {
    return {
      ...none,
      canCitizenAction: citizenActions.length > 0,
      citizenActions,
      isReporter,
    };
  }

  if (actor.role !== "AUTHORITY") {
    return { ...none, isReporter, citizenActions };
  }

  const transitions = AUTHORITY_TRANSITIONS[report.status] ?? [];

  if (actor.authorityBody === "MLA") {
    const isMlaAssigned =
      !!actor.mlaId && report.assignedMlaId === actor.mlaId;
    return {
      ...none,
      canMlaAction: isMlaAssigned,
      isMlaAssigned,
      isReporter,
      citizenActions,
    };
  }

  const isDepartmentAssigned =
    report.assignedAuthorityId !== null &&
    report.assignedAuthorityId === actor.id;
  const unresolved = !["CONFIRMED_FIXED", "REJECTED"].includes(report.status);
  const departmentActions: DepartmentAction[] = [];

  if (isDepartmentAssigned && unresolved) {
    if (["ASSIGNED", "REOPENED"].includes(report.status)) {
      departmentActions.push("START_WORK");
    }
    if (["ASSIGNED", "IN_PROGRESS", "REOPENED"].includes(report.status)) {
      departmentActions.push("NOTE", "UPLOAD_FIX_PHOTO", "MARK_FIXED", "REJECT");
    }
  }

  return {
    canUpdateStatus: isDepartmentAssigned && transitions.length > 0,
    statusTransitions: isDepartmentAssigned ? transitions : [],
    canMlaAction: false,
    canDepartmentAction: departmentActions.length > 0,
    departmentActions,
    canCitizenAction: citizenActions.length > 0,
    citizenActions,
    isDepartmentAssigned,
    isMlaAssigned: false,
    isReporter,
  };
}
