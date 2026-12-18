
"use client";

import { useEffect, useState } from "react";
import {
  Trophy,
  Medal,
  Star,
  ShieldCheck,
  Target,
  Users,
  Award,
  TrendingUp,
  Loader2,
  Sparkles,
  Crown,
} from "lucide-react";

type BadgeType =
  | "FIRST_REPORT"
  | "CIVIC_HERO"
  | "COMMUNITY_CHAMPION"
  | "PROBLEM_SOLVER"
  | "VERIFIED_CITIZEN"
  | "CONSISTENT_CONTRIBUTOR";

type RewardData = {
  profile: {
    id: string;
    name: string | null;
    civicPoints: number;
    confirmedReports: number;
    rank: number | null;
    level: string;
  };
  badges: {
    id: string;
    badgeType: BadgeType;
    earnedAt: string;
  }[];
  recentActivity: {
    id: string;
    points: number;
    reason: string;
    createdAt: string;
  }[];
  leaderboard: {
    rank: number;
    id: string;
    name: string | null;
    civicPoints: number;
  }[];
};

const BADGES: {
  type: BadgeType;
  name: string;
  description: string;
  icon: typeof Trophy;
}[] = [
  {
    type: "FIRST_REPORT",
    name: "First Reporter",
    description: "Confirm your first resolved civic issue.",
    icon: Star,
  },
  {
    type: "PROBLEM_SOLVER",
    name: "Problem Solver",
    description: "Confirm 3 resolved civic issues.",
    icon: Target,
  },
  {
    type: "CIVIC_HERO",
    name: "Civic Hero",
    description: "Confirm 5 resolved civic issues.",
    icon: ShieldCheck,
  },
  {
    type: "COMMUNITY_CHAMPION",
    name: "Community Champion",
    description: "Confirm 10 resolved civic issues.",
    icon: Crown,
  },
  {
    type: "VERIFIED_CITIZEN",
    name: "Verified Citizen",
    description: "Complete citizen verification.",
    icon: Award,
  },
  {
    type: "CONSISTENT_CONTRIBUTOR",
    name: "Consistent Contributor",
    description: "Maintain consistent civic participation.",
    icon: TrendingUp,
  },
];

const LEVELS = [
  { name: "BRONZE", minimum: 0, next: 100 },
  { name: "SILVER", minimum: 100, next: 250 },
  { name: "GOLD", minimum: 250, next: 500 },
  { name: "PLATINUM", minimum: 500, next: null },
];

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export default function CitizenRewards() {
  const [data, setData] = useState<RewardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadRewards() {
      try {
        const response = await fetch("/api/rewards", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load rewards information.");
        }

        const result: RewardData = await response.json();

        if (active) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRewards();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8">
        <div className="flex items-center justify-center gap-3 text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading citizen rewards...
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-3">
          <Trophy className="h-6 w-6 text-amber-500" />
          <div>
            <h2 className="font-semibold text-[var(--text-primary)]">
              Citizen Rewards
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Rewards information will be available once your citizen
              account is connected.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const points = data.profile.civicPoints;
  const currentLevel =
    LEVELS.findLast((level) => points >= level.minimum) ?? LEVELS[0];

  const nextLevel = LEVELS.find(
    (level) => level.minimum > points
  );

  const progress = nextLevel
    ? Math.min(
        100,
        ((points - currentLevel.minimum) /
          (nextLevel.minimum - currentLevel.minimum)) *
          100
      )
    : 100;

  const earnedBadgeTypes = new Set(
    data.badges.map((badge) => badge.badgeType)
  );

  return (
    <section className="space-y-6">
      {/* Section heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-green-500" />
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              Citizen Rewards
            </h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Every meaningful contribution makes your community stronger.
          </p>
        </div>

        <span className="rounded-full border border-green-500/30 bg-green-500/5 px-3 py-1 text-xs font-semibold text-green-600 dark:text-green-400">
          {currentLevel.name} LEVEL
        </span>
      </div>

      {/* Main statistics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--text-secondary)]">
              Civic Points
            </span>
            <Star className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {points.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Total earned points
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--text-secondary)]">
              Confirmed Fixes
            </span>
            <ShieldCheck className="h-5 w-5 text-green-500" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {data.profile.confirmedReports}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Issues successfully resolved
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--text-secondary)]">
              Badges Earned
            </span>
            <Medal className="h-5 w-5 text-green-500" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {data.badges.length}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Achievements unlocked
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--text-secondary)]">
              Leaderboard Rank
            </span>
            <Trophy className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {data.profile.rank ? `#${data.profile.rank}` : "-"}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Citizen ranking
          </p>
        </div>
      </div>

      {/* Level progression */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[var(--text-primary)]">
              Your Civic Journey
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {nextLevel
                ? `${nextLevel.minimum - points} more points to reach ${nextLevel.name}.`
                : "You've reached the highest civic level!"}
            </p>
          </div>
          <span className="text-sm font-bold text-amber-500">
            {points} PTS
          </span>
        </div>

        <div className="mt-5 h-3 overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-green-500 to-lime-400 transition-all duration-700"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-3 flex justify-between text-xs text-[var(--text-secondary)]">
          <span>{currentLevel.name}</span>
          <span>{nextLevel ? nextLevel.name : "MAX LEVEL"}</span>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2">
          {LEVELS.map((level) => {
            const reached = points >= level.minimum;

            return (
              <div
                key={level.name}
                className={`rounded-xl border p-3 text-center ${
                  reached
                    ? "border-green-500/40 bg-green-500/10"
                    : "border-[var(--border)] bg-[var(--surface-muted)]"
                }`}
              >
                <p
                  className={`text-xs font-bold ${
                    reached
                      ? "text-green-600 dark:text-green-400"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {level.name}
                </p>
                <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                  {level.minimum}+ pts
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Badges */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[var(--text-primary)]">
              Achievement Collection
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Unlock badges through meaningful civic participation.
            </p>
          </div>
          <Medal className="h-6 w-6 text-green-500" />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BADGES.map((badge) => {
            const earned = earnedBadgeTypes.has(badge.type);
            const Icon = badge.icon;

            return (
              <div
                key={badge.type}
                className={`flex items-start gap-3 rounded-xl border p-4 ${
                  earned
                    ? "border-green-500/40 bg-green-500/5"
                    : "border-[var(--border)] bg-[var(--surface-muted)] opacity-70"
                }`}
              >
                <div
                  className={`rounded-xl p-3 ${
                    earned
                      ? "bg-green-500/15 text-green-500"
                      : "bg-[var(--surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {badge.name}
                    </p>
                    {earned && (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-green-500" />
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {badge.description}
                  </p>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    {earned ? "Unlocked" : "Locked"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity and leaderboard */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-green-500" />
            <h3 className="font-semibold text-[var(--text-primary)]">
              Recent Activity
            </h3>
          </div>

          <div className="mt-4 space-y-3">
            {data.recentActivity.length > 0 ? (
              data.recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {activity.reason}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {formatDate(activity.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-green-500">
                    +{activity.points} pts
                  </span>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                Your first reward is waiting. Keep contributing!
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-green-500" />
            <h3 className="font-semibold text-[var(--text-primary)]">
              Civic Leaderboard
            </h3>
          </div>

          <div className="mt-4 space-y-3">
            {data.leaderboard.length > 0 ? (
              data.leaderboard.map((citizen) => {
                const isCurrentUser = citizen.id === data.profile.id;

                return (
                  <div
                    key={citizen.id}
                    className={`flex items-center gap-3 rounded-xl p-3 ${
                      isCurrentUser
                        ? "border border-green-500/30 bg-green-500/5"
                        : "bg-[var(--surface-muted)]"
                    }`}
                  >
                    <span className="w-7 text-center text-sm font-bold text-[var(--text-secondary)]">
                      #{citizen.rank}
                    </span>

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-500/10 text-sm font-bold text-green-500">
                      {(citizen.name || "C").charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {citizen.name || "Citizen"}
                        {isCurrentUser && (
                          <span className="ml-2 text-xs font-medium text-green-500">
                            You
                          </span>
                        )}
                      </p>
                    </div>

                    <span className="shrink-0 text-sm font-bold text-amber-500">
                      {citizen.civicPoints.toLocaleString("en-IN")} pts
                    </span>
                  </div>
                );
              })
            ) : (
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                The leaderboard will appear as citizens earn points.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
