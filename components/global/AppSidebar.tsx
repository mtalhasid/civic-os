
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { signOut, useSession } from "next-auth/react";
import { useUIStore } from "@/app/_store/ui";
import {
  LayoutDashboard,
  Trophy,
  ShieldCheck,
  Leaf,
  Menu,
  X,
  Route,
  LogOut,
  User as UserIcon,
  FileText,
  Flame,
} from "lucide-react";

type SidebarUser = {
  name: string | null;
  email: string | null;
  image: string | null;
};

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Reports Feed", href: "/feed", icon: FileText },
  { label: "Leaderboard", href: "/leaderboard", icon: Trophy },
  { label: "Smart Route", href: "/smart-route", icon: Route },
  { label: "Civic Intelligence", href: "/civic-intelligence", icon: Flame },
];

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full min-w-0 overflow-x-hidden max-lg:px-4">
      {children}
    </div>
  );
}

export default function AppSidebar({
  user: serverUser,
}: {
  user?: SidebarUser | null;
}) {
  const pathname = usePathname();
  const { sidebarOpen, setSidebarOpen, toggleSidebar } = useUIStore();
  const { data: session } = useSession();

  const user: SidebarUser | null = session?.user
    ? {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: (session.user as any).image ?? session.user.image ?? null,
      }
    : serverUser ?? null;

  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }, []);

  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }, [pathname]);

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function closeMobileMenu() {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-[9995] cursor-pointer border-0 bg-slate-950/40 p-0 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed z-[9996] flex h-full flex-col overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] shadow-sm transition-all duration-300 ease-in-out ${
          sidebarOpen
            ? "w-64 translate-x-0"
            : "-translate-x-full lg:w-20 lg:translate-x-0"
        }`}
      >
        <div className="pointer-events-none absolute -left-10 -top-10 rotate-45 opacity-[0.025]">
          <Leaf size={200} />
        </div>

        {/* Brand */}
        <div
          className={`relative z-10 mb-3 flex items-center gap-3 px-6 py-6 ${
            !sidebarOpen && "lg:justify-center lg:px-0"
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
            <ShieldCheck size={21} strokeWidth={2.2} />
          </div>

          <div className={`${!sidebarOpen && "lg:hidden"}`}>
            <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
              CIVICOS
            </span>
            <p className="mt-0.5 text-[10px] font-medium tracking-widest text-[var(--text-muted)]">
              CIVIC ENGAGEMENT
            </p>
          </div>
        </div>

        {/* Navigation */}
        <div className="relative z-10 flex-1 space-y-1 overflow-y-auto px-3">
          <p
            className={`mb-3 px-3 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] ${
              !sidebarOpen && "lg:hidden"
            }`}
          >
            Workspace
          </p>

          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobileMenu}
                title={!sidebarOpen ? item.label : undefined}
                className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium no-underline transition-all duration-200 ${
                  active
                    ? "bg-primary/10 text-primary dark:bg-primary/15"
                    : "text-[var(--text-body)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                } ${!sidebarOpen && "lg:justify-center lg:px-0"}`}
              >
                {active && (
                  <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-primary" />
                )}

                <Icon
                  size={19}
                  strokeWidth={active ? 2.3 : 1.8}
                  className={`shrink-0 transition-colors ${
                    active
                      ? "text-primary"
                      : "text-[var(--text-muted)] group-hover:text-primary"
                  }`}
                />

                <span className={`${!sidebarOpen && "lg:hidden"}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* User profile */}
        <div className="relative z-10 border-t border-[var(--border)] px-3 pb-5 pt-4">
          {user ? (
            sidebarOpen ? (
              <div className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-tint)] p-3">
                <Leaf
                  className="pointer-events-none absolute -bottom-2 -right-2 rotate-45 text-primary/5"
                  size={48}
                />

                <div className="relative z-10 mb-3 flex items-center gap-3">
                  {user.image ? (
                    <img
                      src={user.image}
                      alt={user.name ?? "User"}
                      className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {user.name ?? "User"}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {user.email ?? ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="relative z-10 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2 text-xs font-semibold text-[var(--text-body)] transition-all hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                >
                  <LogOut size={14} />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                {user.image ? (
                  <img
                    src={user.image}
                    alt={user.name ?? "User"}
                    className="h-9 w-9 rounded-xl border border-[var(--border)] object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
                    {initials}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={17} />
                </button>
              </div>
            )
          ) : (
            <div className={`flex ${sidebarOpen ? "" : "justify-center"}`}>
              <Link
                href="/login"
                title={!sidebarOpen ? "Sign in" : undefined}
                className={`flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-md ${
                  !sidebarOpen && "lg:h-10 lg:w-10 lg:px-0"
                }`}
              >
                <UserIcon size={17} />
                <span className={`${!sidebarOpen && "lg:hidden"}`}>
                  Sign in
                </span>
              </Link>
            </div>
          )}
        </div>

        {/* Desktop collapse */}
        <button
          type="button"
          onClick={toggleSidebar}
          className="absolute bottom-5 right-4 hidden rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-primary lg:flex"
          aria-label="Toggle sidebar"
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          {sidebarOpen ? <X size={17} /> : <Menu size={17} />}
        </button>
      </aside>
    </>
  );
}
