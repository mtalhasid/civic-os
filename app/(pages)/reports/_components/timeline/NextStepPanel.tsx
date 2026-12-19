
"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  Landmark,
  Shield,
  Upload,
  Users,
  XCircle,
} from "lucide-react";

import {
  getAllowedActions,
  type CitizenAction,
  type DepartmentAction,
  type MlaAction,
  type PermissionActor,
  type PermissionReport,
} from "@/lib/reports/permissions";
import {
  buildTimeline,
  formatClockParts,
  formatExact,
  type TimelineAuthorities,
  type TimelineClock,
  type TimelineEventInput,
  type TimelineReportInput,
  type TimelineViewModel,
} from "@/lib/reports/timeline";

export interface NextStepReport
  extends TimelineReportInput,
    PermissionReport {
  id: string;
}

const DEPARTMENT_ACTION_LABELS: Record<DepartmentAction, string> = {
  NOTE: "Add a note",
  START_WORK: "Start work",
  UPLOAD_FIX_PHOTO: "Upload fix photo",
  MARK_FIXED: "Mark fixed",
  REJECT: "Reject report",
};

const MLA_ACTION_LABELS: Record<MlaAction, string> = {
  ACKNOWLEDGE: "Acknowledge",
  FORWARD: "Forward to department",
  FOLLOW_UP: "Follow up",
};

const CITIZEN_ACTION_LABELS: Record<CitizenAction, string> = {
  CONFIRM_FIXED: "Confirm fixed",
  NOT_FIXED: "Not fixed",
  DISPUTE_REJECTION: "Dispute rejection",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text-heading)] placeholder:text-[var(--text-muted)] outline-none transition-colors focus:border-green-500 focus:ring-2 focus:ring-green-500/20";

const ACTION_BUTTON_CLASS =
  "rounded-lg border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]";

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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function LiveClock({
  clock,
  now,
}: {
  clock: TimelineClock | null;
  now: number;
}) {
  if (!clock || !clock.endsAt) {
    return (
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
        <Clock3 size={14} />
        No active clock
      </div>
    );
  }

  const remaining = new Date(clock.endsAt).getTime() - now;
  const parts = formatClockParts(Math.abs(remaining));
  const overdue = remaining < 0;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Clock3
        size={14}
        className={
          overdue
            ? "text-red-600 dark:text-red-400"
            : "text-green-700 dark:text-green-300"
        }
      />

      <span className="text-xs font-semibold text-[var(--text-body)]">
        {clock.label}
      </span>

      <span
        className={`text-xs font-bold tabular-nums ${
          overdue
            ? "text-red-700 dark:text-red-300"
            : "text-[var(--text-heading)]"
        }`}
      >
        {overdue ? "overdue by " : ""}
        {parts.d}d {parts.h}h {parts.m}m {parts.s}s
      </span>

      <span className="text-[10px] text-[var(--text-muted)]">
        due {formatExact(clock.endsAt)}
      </span>
    </div>
  );
}

function MlaCard({ model }: { model: TimelineViewModel }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3">
      {model.mlaPhotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={model.mlaPhotoUrl}
          alt={model.mlaName}
          className="h-10 w-10 rounded-full object-cover ring-2 ring-violet-500/30"
        />
      ) : (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-violet-700 ring-2 ring-violet-500/30 dark:text-violet-300">
          <Landmark size={16} />
        </div>
      )}

      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Escalation contact
        </p>

        <p className="truncate text-sm font-bold text-[var(--text-heading)]">
          {model.mlaName}
        </p>

        <p className="text-[11px] leading-relaxed text-[var(--text-body)]">
          If the department misses the deadline, the report escalates to{" "}
          {model.mlaName}.
        </p>
      </div>
    </div>
  );
}

function PhotoInput({
  label,
  onFile,
  required,
}: {
  label: string;
  onFile: (file: File | null) => void;
  required?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-green-500/30 bg-green-500/5 px-3 py-3 transition-colors hover:border-green-500/60 hover:bg-green-500/10 focus-within:ring-2 focus-within:ring-green-500/30 dark:border-green-500/25">
      <Upload
        size={14}
        className="shrink-0 text-green-700 dark:text-green-300"
      />

      <span className="text-xs font-bold text-green-800 dark:text-green-300">
        {label}
        {required ? " (required)" : " (optional)"}
      </span>

      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function DepartmentActions({
  report,
  allowed,
  onChanged,
}: {
  report: NextStepReport;
  allowed: ReturnType<typeof getAllowedActions>;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<DepartmentAction | "">("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);

  const actions = allowed.departmentActions;

  async function submit() {
    if (!mode || pending) return;

    setPending(true);

    try {
      const payload: Record<string, unknown> = { action: mode };

      if (note.trim()) payload.note = note.trim();
      if (mode === "REJECT") payload.rejectionReason = reason.trim();

      if (file && (mode === "UPLOAD_FIX_PHOTO" || mode === "MARK_FIXED")) {
        payload.photoUrl = await fileToDataUrl(file);
      }

      const res = await fetch(`/api/reports/${report.id}/department-actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(data.error || "Action failed");
        return;
      }

      toast.success("Report updated");
      setMode("");
      setNote("");
      setReason("");
      setFile(null);
      onChanged();
    } finally {
      setPending(false);
    }
  }

  if (actions.length === 0) return null;

  return (
    <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Shield size={15} className="text-sky-700 dark:text-sky-300" />

        <h4 className="text-sm font-bold text-[var(--text-heading)]">
          Department actions
        </h4>
      </div>

      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => setMode(mode === action ? "" : action)}
            className={`${ACTION_BUTTON_CLASS} ${
              mode === action
                ? "border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-body)] hover:border-sky-400 hover:bg-sky-500/5"
            }`}
          >
            {DEPARTMENT_ACTION_LABELS[action]}
          </button>
        ))}
      </div>

      {mode && (
        <div className="mt-4 space-y-3">
          {(mode === "NOTE" ||
            mode === "UPLOAD_FIX_PHOTO" ||
            mode === "MARK_FIXED" ||
            mode === "REJECT") && (
            <textarea
              className={`${INPUT_CLASS} min-h-[80px] resize-y`}
              value={mode === "REJECT" ? reason : note}
              onChange={(e) =>
                mode === "REJECT"
                  ? setReason(e.target.value)
                  : setNote(e.target.value)
              }
              placeholder={
                mode === "NOTE"
                  ? "Add a note for the record..."
                  : mode === "REJECT"
                    ? "Reason for rejection (will be public)..."
                    : "Optional note..."
              }
            />
          )}

          {(mode === "UPLOAD_FIX_PHOTO" || mode === "MARK_FIXED") && (
            <PhotoInput
              label={mode === "MARK_FIXED" ? "Fix photo" : "Work photo"}
              required={mode === "MARK_FIXED"}
              onFile={setFile}
            />
          )}

          {file && (
            <div className="flex items-center gap-2 rounded-lg border border-green-500/20 bg-green-500/5 px-3 py-2">
              <CheckCircle2
                size={14}
                className="shrink-0 text-green-700 dark:text-green-300"
              />

              <p className="min-w-0 truncate text-[11px] font-medium text-[var(--text-body)]">
                {file.name} selected
              </p>

              <button
                type="button"
                onClick={() => setFile(null)}
                className="ml-auto shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-heading)]"
                aria-label="Remove selected photo"
              >
                <XCircle size={15} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="w-full rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            {pending ? "Submitting..." : "Submit"}
          </button>
        </div>
      )}
    </div>
  );
}

function MlaActions({
  report,
  allowed,
  onChanged,
}: {
  report: NextStepReport;
  allowed: ReturnType<typeof getAllowedActions>;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<MlaAction | "">("");
  const [note, setNote] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!mode || pending) return;

    setPending(true);

    try {
      const res = await fetch(`/api/reports/${report.id}/mla-actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          note: note || undefined,
          evidenceUrl: evidenceUrl || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(data.error || "Action failed");
        return;
      }

      toast.success("MLA action recorded");
      setMode("");
      setNote("");
      setEvidenceUrl("");
      onChanged();
    } finally {
      setPending(false);
    }
  }

  if (!allowed.canMlaAction) return null;

  return (
    <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Users size={15} className="text-violet-700 dark:text-violet-300" />

        <h4 className="text-sm font-bold text-[var(--text-heading)]">
          MLA actions
        </h4>
      </div>

      <div className="flex flex-wrap gap-2">
        {(Object.keys(MLA_ACTION_LABELS) as MlaAction[]).map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => setMode(mode === action ? "" : action)}
            className={`${ACTION_BUTTON_CLASS} ${
              mode === action
                ? "border-violet-500 bg-violet-500/15 text-violet-800 dark:text-violet-200"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-body)] hover:border-violet-400 hover:bg-violet-500/5"
            }`}
          >
            {MLA_ACTION_LABELS[action]}
          </button>
        ))}
      </div>

      {mode && (
        <div className="mt-4 space-y-3">
          <textarea
            className={`${INPUT_CLASS} min-h-[80px] resize-y`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the record (optional)..."
          />

          {mode !== "ACKNOWLEDGE" && (
            <input
              className={INPUT_CLASS}
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="Evidence link (optional)..."
            />
          )}

          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="w-full rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            {pending ? "Submitting..." : "Submit"}
          </button>
        </div>
      )}
    </div>
  );
}

function CitizenActions({
  report,
  allowed,
  onChanged,
}: {
  report: NextStepReport;
  allowed: ReturnType<typeof getAllowedActions>;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState<CitizenAction | "">("");

  async function run(action: CitizenAction) {
    if (pending) return;

    setPending(action);

    try {
      const url =
        action === "DISPUTE_REJECTION"
          ? `/api/reports/${report.id}/dispute`
          : `/api/reports/${report.id}/verify`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body:
          action === "DISPUTE_REJECTION"
            ? undefined
            : JSON.stringify({ verified: action === "CONFIRM_FIXED" }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(data.error || "Action failed");
        return;
      }

      toast.success(
        action === "CONFIRM_FIXED"
          ? "Fix confirmed"
          : action === "NOT_FIXED"
            ? "Issue reopened"
            : "Rejection disputed"
      );

      onChanged();
    } finally {
      setPending("");
    }
  }

  if (!allowed.canCitizenAction) return null;

  return (
    <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-4">
      <div className="mb-3 flex items-center gap-2">
        <CheckCircle2
          size={15}
          className="text-green-700 dark:text-green-300"
        />

        <h4 className="text-sm font-bold text-[var(--text-heading)]">
          Your response
        </h4>
      </div>

      <div className="flex flex-wrap gap-2">
        {allowed.citizenActions.map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => run(action)}
            disabled={!!pending}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-50 ${
              action === "NOT_FIXED" || action === "DISPUTE_REJECTION"
                ? "border-red-500/30 bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300"
                : "border-green-500/30 bg-green-500/10 text-green-800 hover:bg-green-500/20 dark:text-green-300"
            }`}
          >
            {action === "CONFIRM_FIXED" && <CheckCircle2 size={13} />}

            {(action === "NOT_FIXED" || action === "DISPUTE_REJECTION") && (
              <XCircle size={13} />
            )}

            {pending === action
              ? "Submitting..."
              : CITIZEN_ACTION_LABELS[action]}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function NextStepPanel({
  report,
  events,
  authorities,
  actor,
  onChanged,
}: {
  report: NextStepReport;
  events: TimelineEventInput[];
  authorities?: TimelineAuthorities;
  actor: PermissionActor | null;
  onChanged: () => void;
}) {
  const now = useNow(1000);

  const model = useMemo(
    () =>
      now === null
        ? null
        : buildTimeline(report, events, authorities, new Date(now)),
    [report, events, authorities, now]
  );

  const allowed = useMemo(
    () => getAllowedActions(actor, report),
    [actor, report]
  );

  if (!model) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <div className="h-5 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />

        <div className="mt-4 h-16 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  const hasActions =
    allowed.canDepartmentAction ||
    allowed.canMlaAction ||
    allowed.canCitizenAction;

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-500/10 text-green-700 dark:text-green-300">
          <ChevronDown size={17} className="rotate-90" />
        </div>

        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--text-heading)]">
            What happens next
          </h3>

          <p className="text-[11px] text-[var(--text-muted)]">
            Current status and required action
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <p className="text-sm font-semibold leading-relaxed text-[var(--text-heading)]">
          {model.summary.sentence}
        </p>

        <LiveClock clock={model.clock} now={now ?? 0} />

        <p className="text-[13px] leading-relaxed text-[var(--text-body)]">
          {model.summary.nextStep}
        </p>

        <MlaCard model={model} />

        {hasActions ? (
          <div className="space-y-3">
            <CitizenActions
              report={report}
              allowed={allowed}
              onChanged={onChanged}
            />

            <DepartmentActions
              report={report}
              allowed={allowed}
              onChanged={onChanged}
            />

            <MlaActions
              report={report}
              allowed={allowed}
              onChanged={onChanged}
            />
          </div>
        ) : (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-xs font-medium text-[var(--text-muted)]">
            You are viewing this report read-only.
          </p>
        )}
      </div>
    </div>
  );
}
