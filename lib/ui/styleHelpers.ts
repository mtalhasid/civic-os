/**
 * Style Helper Functions
 * Replaces global CSS classes with inline style objects
 */

export type ReportStatus = 
  | 'REPORTED' 
  | 'ASSIGNED' 
  | 'IN_PROGRESS' 
  | 'RESOLVED_PENDING_VERIFICATION' 
  | 'CONFIRMED_FIXED' 
  | 'REOPENED' 
  | 'REJECTED';

export type RankType = 'gold' | 'silver' | 'bronze' | 'shame';

export type TimelineState = 'done' | 'active' | 'pending';

export type WardDensity = 'low' | 'medium' | 'high' | 'critical';

/**
 * Status Badge Styles
 * Replaces: .status-reported, .status-assigned, etc.
 */
export function getStatusStyle(status: ReportStatus): React.CSSProperties {
  const styles: Record<ReportStatus, React.CSSProperties> = {
    REPORTED: {
      color: '#ef4444',
      background: '#fef2f2',
      border: '1px solid #fca5a5',
    },
    ASSIGNED: {
      color: '#3b82f6',
      background: '#eff6ff',
      border: '1px solid #93c5fd',
    },
    IN_PROGRESS: {
      color: '#f59e0b',
      background: '#fffbeb',
      border: '1px solid #fcd34d',
    },
    RESOLVED_PENDING_VERIFICATION: {
      color: '#a855f7',
      background: '#faf5ff',
      border: '1px solid #d8b4fe',
    },
    CONFIRMED_FIXED: {
      color: '#16a34a',
      background: '#dcfce7',
      border: '1px solid #bbf7d0',
    },
    REOPENED: {
      color: '#f97316',
      background: '#fff7ed',
      border: '1px solid #fdba74',
    },
    REJECTED: {
      color: '#6b7280',
      background: '#f9fafb',
      border: '1px solid #d1d5db',
    },
  };

  return styles[status] || styles.REPORTED;
}

/**
 * Rank Badge Styles
 * Replaces: .rank-gold, .rank-silver, .rank-bronze, .rank-shame
 */
export function getRankStyle(rank: RankType): React.CSSProperties {
  const styles: Record<RankType, React.CSSProperties> = {
    gold: {
      color: '#f59e0b',
      background: '#fef3c7',
    },
    silver: {
      color: '#9ca3af',
      background: '#f3f4f6',
    },
    bronze: {
      color: '#b45309',
      background: '#fef3c7',
    },
    shame: {
      color: '#dc2626',
      background: '#fff1f2',
    },
  };

  return styles[rank];
}

/**
 * Timeline Line Styles
 * Replaces: .timeline-line-active, .timeline-line-pending
 */
export function getTimelineLineStyle(state: 'active' | 'pending'): React.CSSProperties {
  return {
    background: state === 'active' ? '#bbf7d0' : '#e5e7eb',
  };
}

/**
 * Timeline Dot Styles
 * Replaces: .timeline-dot-done, .timeline-dot-active, .timeline-dot-pending
 */
export function getTimelineDotStyle(state: TimelineState): React.CSSProperties {
  const styles: Record<TimelineState, React.CSSProperties> = {
    done: {
      background: '#16a34a',
      color: '#ffffff',
    },
    active: {
      background: '#dcfce7',
      border: '2px solid #16a34a',
      color: '#16a34a',
    },
    pending: {
      background: '#f3f4f6',
      border: '2px solid #e5e7eb',
      color: '#9ca3af',
    },
  };

  return styles[state];
}

/**
 * Map Ward Fill Colors
 * Replaces: .map-ward-low, .map-ward-medium, .map-ward-high, .map-ward-critical
 */
export function getWardFillColor(density: WardDensity): string {
  const colors: Record<WardDensity, string> = {
    low: '#bbf7d0',
    medium: '#4ade80',
    high: '#f59e0b',
    critical: '#ef4444',
  };

  return colors[density];
}

/**
 * Alert/Escalated Badge Style
 * Replaces: .alert-escalated
 */
export function getAlertStyle(): React.CSSProperties {
  return {
    color: '#dc2626',
    background: '#fef2f2',
    border: '1px solid #fca5a5',
    borderRadius: '9px',
    padding: '10px 14px',
    fontWeight: 600,
    fontSize: '13px',
  };
}
