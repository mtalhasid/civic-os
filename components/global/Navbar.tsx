
"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import {
  Search,
  X,
  QrCode,
  Menu,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { signOut } from "next-auth/react";
import QRCodeLib from "qrcode";
import { useUIStore } from "@/app/_store/ui";

type NavbarProps = {
  user: {
    id: string;
    name?: string | null;
    role: "CITIZEN" | "AUTHORITY";
  } | null;
};

function QrModal({ onClose }: { onClose: () => void }) {
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = `${window.location.origin}/upload`;

    QRCodeLib.toDataURL(url, {
      width: 300,
      margin: 2,
      color: { dark: "#16a34a", light: "#ffffff" },
    }).then(setQrSrc);
  }, []);

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === overlayRef.current) onClose();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
    >
      <div className="relative flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-primary">
            <QrCode size={22} />
          </div>
          <p className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Scan to Report
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Point your phone camera at the code
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white p-2">
          {qrSrc ? (
            <img
              src={qrSrc}
              alt="QR code to report a civic issue"
              width={260}
              height={260}
              className="block"
            />
          ) : (
            <div className="flex h-[260px] w-[260px] items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-green-600 border-t-transparent" />
            </div>
          )}
        </div>

        <p className="text-center text-xs leading-relaxed text-[var(--text-muted)]">
          Opens the report form - no login required
        </p>
      </div>
    </div>
  );
}

export default function Navbar({ user }: NavbarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [mounted, setMounted] = useState(false);

  const { theme, setTheme } = useTheme();

  const {
    searchOpen,
    setSearchOpen,
    qrOpen,
    setQrOpen,
    sidebarOpen,
    toggleSidebar,
  } = useUIStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  const inputClasses =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition-all placeholder:text-[var(--text-muted)] hover:border-[var(--grey-400)] focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <>
      <header className="sticky top-0 z-[9990] border-b border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-xl">
        <div className="flex h-16 min-w-0 items-center justify-between gap-3 pl-14 pr-4 lg:pl-8 lg:pr-8">
          {/* Mobile menu */}
          <button
            type="button"
            onClick={toggleSidebar}
            className="fixed left-3 top-3.5 z-[9991] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--text-body)] shadow-sm transition-colors hover:bg-[var(--surface-hover)] lg:hidden"
            aria-label={sidebarOpen ? "Close menu" : "Open menu"}
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          {/* Desktop search */}
          <div className="hidden min-w-0 max-w-xl flex-1 lg:block">
            <div className="group relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] transition-colors group-focus-within:text-primary"
                size={17}
              />
              <input
                type="text"
                placeholder="Search reports, areas, or categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={inputClasses}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] xl:block">
                Search
              </span>
            </div>
          </div>

          <div className="flex-1 lg:hidden" />

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {user?.role === "AUTHORITY" && user.name && (
              <div className="hidden items-center gap-2 rounded-xl border border-primary/30 bg-[var(--surface-tint)] px-3 py-2 sm:flex">
                <span className="max-w-[10rem] truncate text-xs font-semibold text-[var(--text-primary)]">
                  Acting as {user.name}
                </span>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/authorities" })}
                  className="text-xs font-bold text-primary transition-colors hover:text-primary/80"
                >
                  Switch
                </button>
              </div>
            )}
            {/* Mobile search */}
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[var(--text-body)] transition-colors hover:bg-[var(--surface-hover)] hover:text-primary lg:hidden"
              aria-label="Search"
            >
              {searchOpen ? <X size={18} /> : <Search size={18} />}
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[var(--text-body)] transition-all hover:border-primary/30 hover:bg-[var(--surface-tint)] hover:text-primary"
              aria-label={
                !mounted
                  ? "Toggle theme"
                  : theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
              }
              title={
                !mounted
                  ? "Toggle theme"
                  : theme === "dark"
                    ? "Light mode"
                    : "Dark mode"
              }
            >
              {mounted ? (
                theme === "dark" ? (
                  <Sun size={18} />
                ) : (
                  <Moon size={18} />
                )
              ) : (
                <Moon size={18} />
              )}
            </button>

            {/* QR code */}
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[var(--text-body)] transition-all hover:border-primary/30 hover:bg-[var(--surface-tint)] hover:text-primary"
              aria-label="Show QR code"
              title="Scan to report"
            >
              <QrCode size={18} />
            </button>

            {/* Quick Report (AI) */}
            <Link
              href="/upload"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-green-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
              aria-label="Report an Issue"
              title="AI-powered quick reporting"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                viewBox="0 0 20 20"
              >
                <path d="M10 4v12M4 10h12" />
              </svg>
              <span className="hidden sm:inline">Report Issue</span>
            </Link>
          </div>
        </div>

        {/* Mobile search */}
        {searchOpen && (
          <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 pb-4 pt-3 lg:hidden">
            <div className="group relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] transition-colors group-focus-within:text-primary"
                size={17}
              />
              <input
                type="text"
                placeholder="Search reports, areas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                className={inputClasses}
              />
            </div>
          </div>
        )}
      </header>

      {qrOpen && <QrModal onClose={() => setQrOpen(false)} />}
    </>
  );
}
