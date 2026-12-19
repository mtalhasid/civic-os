
/**
 * Style Helper Functions
 * Shared theme-aware inline styles for CivicOS.
 */

export type ReportStatus =
  | "REPORTED"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "RESOLVED_PENDING_VERIFICATION"
  | "CONFIRMED_FIXED"
  | "REOPENED"
  | "REJECTED";

export type RankType = "gold" | "silver" | "bronze" | "shame";

export type TimelineState = "done" | "active" | "pending";

export type WardDensity = "low" | "medium" | "high" | "critical";

type StatusColors = {
  color: string;
  background: string;
  border: string;
};

const statusColors: Record<ReportStatus, StatusColors> = {
  REPORTED: {
    color: "var(--status-reported-text, #b91c1c)",
    background: "var(--status-reported-bg, #fef2f2)",
    border: "1px solid var(--status-reported-border, #fca5a5)",
  },
  ASSIGNED: {
    color: "var(--status-assigned-text, #1d4ed8)",
    background: "var(--status-assigned-bg, #eff6ff)",
    border: "1px solid var(--status-assigned-border, #93c5fd)",
  },
  IN_PROGRESS: {
    color: "var(--status-progress-text, #92400e)",
    background: "var(--status-progress-bg, #fffbeb)",
    border: "1px solid var(--status-progress-border, #fcd34d)",
  },
  RESOLVED_PENDING_VERIFICATION: {
    color: "var(--status-verification-text, #7e22ce)",
    background: "var(--status-verification-bg, #faf5ff)",
    border: "1px solid var(--status-verification-border, #d8b4fe)",
  },
  CONFIRMED_FIXED: {
    color: "var(--status-fixed-text, #15803d)",
    background: "var(--status-fixed-bg, #dcfce7)",
    border: "1px solid var(--status-fixed-border, #86efac)",
  },
  REOPENED: {
    color: "var(--status-reopened-text, #c2410c)",
    background: "var(--status-reopened-bg, #fff7ed)",
    border: "1px solid var(--status-reopened-border, #fdba74)",
  },
  REJECTED: {
    color: "var(--status-rejected-text, #4b5563)",
    background: "var(--status-rejected-bg, #f9fafb)",
    border: "1px solid var(--status-rejected-border, #d1d5db)",
  },
};

export function getStatusStyle(status: ReportStatus): React.CSSProperties {
  return {
    ...statusColors[status],
    borderRadius: "9999px",
    fontWeight: 600,
  };
}

export function getRankStyle(rank: RankType): React.CSSProperties {
  const styles: Record<RankType, React.CSSProperties> = {
    gold: {
      color: "#92400e",
      background: "#fef3c7",
    },
    silver: {
      color: "#4b5563",
      background: "#f3f4f6",
    },
    bronze: {
      color: "#92400e",
      background: "#fef3c7",
    },
    shame: {
      color: "#be123c",
      background: "#fff1f2",
    },
  };

  return styles[rank];
}

export function getTimelineLineStyle(
  state: "active" | "pending"
): React.CSSProperties {
  return {
    background:
      state === "active"
        ? "var(--timeline-active, #86efac)"
        : "var(--timeline-pending, #e5e7eb)",
  };
}

export function getTimelineDotStyle(
  state: TimelineState
): React.CSSProperties {
  const styles: Record<TimelineState, React.CSSProperties> = {
    done: {
      background: "var(--timeline-done-bg, #16a34a)",
      color: "#ffffff",
    },
    active: {
      background: "var(--timeline-active-bg, #dcfce7)",
      border: "2px solid var(--timeline-active-border, #16a34a)",
      color: "var(--timeline-active-text, #15803d)",
    },
    pending: {
      background: "var(--timeline-pending-bg, #f3f4f6)",
      border: "2px solid var(--timeline-pending-border, #d1d5db)",
      color: "var(--timeline-pending-text, #6b7280)",
    },
  };

  return styles[state];
}

export function getWardFillColor(density: WardDensity): string {
  const colors: Record<WardDensity, string> = {
    low: "#bbf7d0",
    medium: "#4ade80",
    high: "#f59e0b",
    critical: "#ef4444",
  };

  return colors[density];
}

export function getAlertStyle(): React.CSSProperties {
  return {
    color: "var(--alert-text, #b91c1c)",
    background: "var(--alert-bg, #fef2f2)",
    border: "1px solid var(--alert-border, #fca5a5)",
    borderRadius: "9px",
    padding: "10px 14px",
    fontWeight: 600,
    fontSize: "13px",
  };
}
