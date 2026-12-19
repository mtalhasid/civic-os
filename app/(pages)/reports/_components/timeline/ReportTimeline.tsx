
"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  Camera,
  Clock3,
  Landmark,
  Timer,
  Undo2,
  XCircle,
} from "lucide-react";

import { useUIStore } from "@/app/_store/ui";
import AuthorityAvatar from "@/components/ui/AuthorityAvatar";
import {
  buildTimeline,
  formatClockParts,
  formatDurationShort,
  formatExact,
  formatRelative,
  type TimelineActor,
  type TimelineActorType,
  type TimelineAuthorities,
  type TimelineClock,
  type TimelineConnector,
  type TimelineEvent,
  type TimelineEventInput,
  type TimelineReportInput,
  type TimelineViewModel,
} from "@/lib/reports/timeline";

const STATUS_PILL: Record<string, string> = {
  REPORTED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ASSIGNED:
    "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300",
  IN_PROGRESS:
    "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300",
  RESOLVED_PENDING_VERIFICATION:
    "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300",
  CONFIRMED_FIXED:
    "border-green-500/40 bg-green-500/15 text-green-800 dark:text-green-200",
  REOPENED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  REJECTED:
    "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
};

const ROLE_LABEL: Record<TimelineActorType, string> = {
  citizen: "Citizen",
  department: "Department",
  mla: "MLA",
  system: "System",
};

function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setNow(Date.now());
    };

    const initial = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);

    return () => {
      clearTimeout(initial);
      clearInterval(id);
    };
  }, [intervalMs]);

  return now;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function Avatar({
  actor,
  size = "md",
}: {
  actor: TimelineActor;
  size?: "md" | "sm";
}) {
  const dim = size === "md" ? "w-10 h-10" : "w-6 h-6";
  const iconSize = size === "md" ? 17 : 11;
  const base = `${dim} flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold`;

  if (actor.type === "department") {
    return (
      <AuthorityAvatar
        name={actor.name}
        src={actor.imageUrl}
        size={size === "md" ? 40 : 24}
      />
    );
  }

  if (actor.imageUrl) {
    return (
      <div
        className={`${base} bg-slate-200 ring-2 ring-[var(--surface)] dark:bg-slate-700`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={actor.imageUrl}
          alt={actor.name}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  if (actor.type === "citizen") {
    return (
      <div
        className={`${base} bg-green-500/10 text-green-700 ring-2 ring-[var(--surface)] dark:text-green-300`}
      >
        <span className={size === "md" ? "text-sm" : "text-[10px]"}>
          {initials(actor.name) || "C"}
        </span>
      </div>
    );
  }

  if (actor.type === "mla") {
    return (
      <div
        className={`${base} bg-violet-500/10 text-violet-700 ring-2 ring-[var(--surface)] dark:text-violet-300`}
      >
        <Landmark size={iconSize} />
      </div>
    );
  }

  return (
    <div
      className={`${base} bg-[var(--surface-muted)] text-[var(--text-muted)] ring-2 ring-[var(--surface)]`}
    >
      <Clock3 size={iconSize} />
    </div>
  );
}

function ActiveClock({
  clock,
  now,
}: {
  clock: TimelineClock | null;
  now: number | null;
}) {
  if (!clock || !clock.endsAt) {
    return (
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
        <Clock3 size={14} />
        No active clock
      </div>
    );
  }

  if (now === null) {
    return (
      <div className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
    );
  }

  const endsMs = new Date(clock.endsAt).getTime();
  const startedMs = clock.startedAt
    ? new Date(clock.startedAt).getTime()
    : endsMs - clock.windowMs;

  const remaining = endsMs - now;
  const total = Math.max(endsMs - startedMs, 1);
  const fraction = Math.min(Math.max(remaining / total, 0), 1);
  const overdue = remaining < 0;
  const atRisk = !overdue && fraction <= 0.25;
  const parts = formatClockParts(Math.abs(remaining));

  const tone = overdue
    ? {
        icon: "bg-red-500/10 text-red-700 dark:text-red-300",
        bar: "bg-red-500",
        text: "text-red-700 dark:text-red-300",
      }
    : atRisk
      ? {
          icon: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
          bar: "bg-amber-500",
          text: "text-amber-700 dark:text-amber-300",
        }
      : {
          icon: "bg-green-500/10 text-green-700 dark:text-green-300",
          bar: "bg-green-500",
          text: "text-[var(--text-heading)]",
        };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}
      >
        {overdue ? <AlertTriangle size={18} /> : <Timer size={18} />}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
          {clock.label}
        </p>

        <p
          className={`text-base font-bold leading-tight tabular-nums ${tone.text}`}
        >
          {overdue && "Overdue by "}
          {parts.d}d {parts.h}h {parts.m}m {parts.s}s
        </p>

        <div className="mt-1.5 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${tone.bar}`}
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function accentBorder(accent: TimelineEvent["accent"]): string {
  switch (accent) {
    case "danger":
      return "border-red-500/30";
    case "mla":
      return "border-violet-500/25";
    case "restart":
      return "border-amber-500/25";
    default:
      return "border-[var(--border)]";
  }
}

function EventCard({
  event,
  nowMs,
  onPhoto,
}: {
  event: TimelineEvent;
  nowMs: number;
  onPhoto: (url: string) => void;
}) {
  const isDanger = event.accent === "danger";
  const isRestart = event.accent === "restart";

  return (
    <li className="relative grid grid-cols-[44px_minmax(0,1fr)] gap-3 pb-5 last:pb-0 sm:grid-cols-[52px_minmax(0,1fr)] sm:gap-4">
      <span
        className={`absolute bottom-0 left-[21px] top-0 w-0 border-l-2 sm:left-[25px] ${
          isDanger
            ? "border-red-500/50"
            : isRestart
              ? "border-amber-500/40"
              : "border-[var(--border)]"
        }`}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col items-center pt-1">
        <Avatar actor={event.actor} />

        <span
          className={`mt-1.5 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
            event.actor.type === "mla"
              ? "border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500"
              : event.actor.type === "department"
                ? "border-sky-700 bg-sky-700 text-white dark:border-sky-500 dark:bg-sky-600"
                : event.actor.type === "citizen"
                  ? "border-green-700 bg-green-700 text-white dark:border-green-600 dark:bg-green-600"
                  : "border-slate-600 bg-slate-600 text-white dark:border-slate-500 dark:bg-slate-500"
          }`}
        >
          {ROLE_LABEL[event.actor.type]}
        </span>
      </div>

      <article
        className={`relative min-w-0 rounded-xl border bg-[var(--surface)] p-4 shadow-sm transition-colors sm:p-5 ${accentBorder(event.accent)}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {isDanger && (
              <span className="inline-flex items-center rounded-md border border-red-500/20 bg-red-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
                Attention
              </span>
            )}

            {isRestart && (
              <span className="inline-flex items-center rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Restart
              </span>
            )}

            {event.chips.map((chip) => (
              <span
                key={chip}
                className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1 text-[10px] font-semibold text-[var(--text-body)]"
              >
                {chip}
              </span>
            ))}
          </div>

          <p className="shrink-0 text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
            {formatRelative(event.occurredAt, nowMs)}
          </p>
        </div>

        <h4 className="mt-2.5 text-sm font-bold leading-snug text-[var(--text-heading)] sm:text-[15px]">
          {event.title}
        </h4>

        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-body)]">
          {event.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar actor={event.actor} size="sm" />

            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[var(--text-heading)]">
                {event.actor.name}
              </p>

              <p className="text-[10px] font-medium text-[var(--text-muted)]">
                {ROLE_LABEL[event.actor.type]}
              </p>
            </div>
          </div>

          <p className="text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
            {formatExact(event.occurredAt)}
          </p>
        </div>

        {event.photoUrl && (
          <button
            type="button"
            onClick={() => onPhoto(event.photoUrl!)}
            className="mt-4 flex w-full items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-2 text-left transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] sm:w-auto"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={event.photoUrl}
              alt={`${event.title} photo`}
              className="h-14 w-16 rounded-md object-cover"
            />

            <span className="pr-3 text-xs font-semibold text-[var(--text-body)]">
              <Camera size={13} className="mr-1.5 inline" />
              View attached photo
            </span>
          </button>
        )}
      </article>
    </li>
  );
}

function ConnectorRow({
  connector,
  now,
}: {
  connector: TimelineConnector;
  now: number | null;
}) {
  const isOverdue = connector.variant === "overdue";
  const isWaiting = connector.variant === "waiting";

  const lineClass = isOverdue
    ? "border-dashed border-red-500"
    : isWaiting
      ? "border-dashed border-green-500"
      : "border-[var(--border)]";

  return (
    <li className="relative grid grid-cols-[44px_minmax(0,1fr)] gap-3 pb-5 sm:grid-cols-[52px_minmax(0,1fr)] sm:gap-4">
      <span
        className={`absolute bottom-0 left-[21px] top-0 w-0 border-l-2 sm:left-[25px] ${lineClass}`}
        aria-hidden="true"
      />

      <div />

      <div>
        {isWaiting && connector.clock ? (
          <div className="flex items-center gap-2 rounded-lg border border-green-500/20 bg-green-500/5 px-3 py-2">
            <Timer
              size={13}
              className="shrink-0 text-green-700 dark:text-green-300"
            />
            <WaitingLabel clock={connector.clock} now={now} />
          </div>
        ) : connector.label ? (
          <div
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              isOverdue
                ? "border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-300"
                : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-body)]"
            }`}
          >
            {isOverdue && <AlertTriangle size={11} />}
            {connector.label}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function WaitingLabel({
  clock,
  now,
}: {
  clock: TimelineClock;
  now: number | null;
}) {
  if (now === null || !clock.endsAt) {
    return (
      <span className="text-xs font-semibold text-[var(--text-body)]">
        {clock.label}
      </span>
    );
  }

  const remaining = new Date(clock.endsAt).getTime() - now;
  const parts = formatClockParts(Math.abs(remaining));
  const overdue = remaining < 0;

  return (
    <span
      className={`text-xs font-semibold tabular-nums ${
        overdue
          ? "text-red-700 dark:text-red-300"
          : "text-green-800 dark:text-green-300"
      }`}
    >
      {clock.label}:{" "}
      {overdue ? "overdue by " : ""}
      {parts.d}d {parts.h}h {parts.m}m {parts.s}s
    </span>
  );
}

export default function ReportTimeline({
  report,
  events,
  authorities,
}: {
  report: TimelineReportInput;
  events: TimelineEventInput[];
  authorities?: TimelineAuthorities;
}) {
  const { data: session } = useSession();
  const { openLightbox, lightboxImage, closeLightbox } = useUIStore();
  const now = useNow(1000);

  const sessionUser = session?.user as
    | { id?: string; image?: string | null }
    | undefined;

  const enrichedReport = useMemo(() => {
    const isReporter =
      !!report.createdBy.id && report.createdBy.id === sessionUser?.id;

    if (!isReporter || report.citizenPhotoUrl || !sessionUser?.image) {
      return report;
    }

    return { ...report, citizenPhotoUrl: sessionUser.image };
  }, [report, sessionUser]);

  const model: TimelineViewModel | null = useMemo(
    () =>
      now === null
        ? null
        : buildTimeline(enrichedReport, events, authorities, new Date(now)),
    [enrichedReport, events, authorities, now]
  );

  const nowMs = now ?? 0;

  if (!model) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <div className="h-5 w-44 animate-pulse rounded-lg bg-[var(--surface-muted)]" />

        <div className="mt-4 space-y-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-[var(--surface-muted)]"
            />
          ))}
        </div>
      </div>
    );
  }

  const eventCount = model.events.length;

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-500/10 text-green-700 dark:text-green-300">
            <Clock3 size={17} />
          </div>

          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-heading)]">
              Event timeline
            </h3>

            <p className="text-[11px] text-[var(--text-muted)]">
              {eventCount} {eventCount === 1 ? "event" : "events"} recorded
            </p>
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
            STATUS_PILL[model.statusKey] ?? STATUS_PILL.REPORTED
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {model.statusLabel}
        </span>
      </div>

      {/* Report age and active clock */}
      <div className="grid grid-cols-1 gap-px border-b border-[var(--border)] bg-[var(--border)] sm:grid-cols-2">
        <div className="bg-[var(--surface)] px-5 py-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Report age
          </p>

          <p className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-heading)] tabular-nums">
            {formatDurationShort(model.reportAgeMs)}
          </p>
        </div>

        <div className="flex items-center bg-[var(--surface)] px-5 py-4">
          <ActiveClock clock={model.clock} now={now} />
        </div>
      </div>

      {/* Activity history */}
      <div className="bg-[var(--surface)] px-4 py-6 sm:px-6">
        <div className="mb-5 flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            Activity history
          </p>

          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            {eventCount} events
          </p>
        </div>

        <ol>
          {model.events.map((event, index) => {
            const connector =
              index > 0 ? model.connectors[index] ?? null : null;

            return (
              <Fragment key={event.id}>
                {connector && connector.variant !== "waiting" && (
                  <ConnectorRow connector={connector} now={now} />
                )}

                <EventCard
                  event={event}
                  nowMs={nowMs}
                  onPhoto={openLightbox}
                />
              </Fragment>
            );
          })}

          {model.connectors
            .filter((c) => c.variant === "waiting")
            .map((connector) => (
              <ConnectorRow
                key={connector.id}
                connector={connector}
                now={now}
              />
            ))}
        </ol>

        {model.reopened && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3">
            <Undo2
              size={15}
              className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300"
            />

            <p className="text-xs font-medium leading-5 text-[var(--text-body)]">
              Citizen reopened this report. It has looped back to{" "}
              {model.departmentName} for another attempt.
            </p>
          </div>
        )}
      </div>

      {/* Photo lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={closeLightbox}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full p-2 text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            onClick={closeLightbox}
            aria-label="Close photo"
          >
            <XCircle size={26} />
          </button>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImage}
            alt="Full size"
            className="max-h-[88vh] max-w-full rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
