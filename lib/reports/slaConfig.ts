const DAY_MS = 86_400_000;

export const SLA = {
  departmentDaysBySeverity: {
    CRITICAL: 2,
    HIGH: 5,
    MEDIUM: 7,
    LOW: 14,
  },
  defaultDepartmentDays: 7,
  mlaResponseDays: 3,
  reopenDays: 3,
  postAcknowledgmentDays: 3,
} as const;

export function demoTimeScale(): number {
  const raw = Number(process.env.DEMO_TIME_SCALE);
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

export function departmentSlaDays(severity?: string | null): number {
  const key = (severity ?? "MEDIUM").toUpperCase();
  return (
    SLA.departmentDaysBySeverity[
      key as keyof typeof SLA.departmentDaysBySeverity
    ] ?? SLA.defaultDepartmentDays
  );
}

function scaledDays(days: number): number {
  return days * demoTimeScale();
}

export function departmentDueAt(
  from: Date,
  severity?: string | null
): Date {
  return new Date(
    from.getTime() + scaledDays(departmentSlaDays(severity)) * DAY_MS
  );
}

export function mlaResponseDueAt(from: Date): Date {
  return new Date(from.getTime() + scaledDays(SLA.mlaResponseDays) * DAY_MS);
}

export function reopenDueAt(from: Date): Date {
  return new Date(from.getTime() + scaledDays(SLA.reopenDays) * DAY_MS);
}

export function postAcknowledgmentDueAt(from: Date): Date {
  return new Date(
    from.getTime() + scaledDays(SLA.postAcknowledgmentDays) * DAY_MS
  );
}
