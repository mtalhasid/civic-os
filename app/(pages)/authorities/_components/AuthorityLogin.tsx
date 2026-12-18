"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Building2, Search, User, Check, ChevronDown } from "lucide-react";
import AuthorityAvatar from "@/components/ui/AuthorityAvatar";

type Option = {
  id: string;
  name: string;
  subtitle: string;
  photoUrl?: string | null;
};

export default function AuthorityLogin({
  departments,
  mlas,
}: {
  departments: Option[];
  mlas: Option[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"departments" | "mla">("departments");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Option | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const options = tab === "departments" ? departments : mlas;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.subtitle.toLowerCase().includes(q)
    );
  }, [options, query]);

  function switchTab(next: "departments" | "mla") {
    setTab(next);
    setQuery("");
    setSelected(null);
    setDropdownOpen(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !code.trim() || pending) return;
    setPending(true);
    setError(null);

    const res = await signIn("credentials", {
      authorityId: selected.id,
      code: code.trim(),
      redirect: false,
    });

    setPending(false);

    if (res?.error) {
      setError("Invalid code");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-tint)] text-primary">
            <Building2 size={24} />
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Authority Sign In
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Select your office and enter your access code
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-hover)] p-1">
            {(
              [
                { key: "departments", label: "Departments" },
                { key: "mla", label: "MLA" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                  tab === t.key
                    ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={selected ? selected.name : query}
                onChange={(e) => {
                  setSelected(null);
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                onFocus={() => setDropdownOpen(true)}
                placeholder={
                  tab === "departments"
                    ? "Search departments..."
                    : "Search MLAs..."
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] outline-none transition-all placeholder:text-[var(--text-muted)] focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />

              {dropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setDropdownOpen(false)}
                  />
                  <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg">
                    {filtered.length === 0 ? (
                      <p className="px-4 py-3 text-sm text-[var(--text-muted)]">
                        No matches
                      </p>
                    ) : (
                      filtered.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setSelected(o);
                            setQuery("");
                            setDropdownOpen(false);
                            setError(null);
                          }}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          {tab === "departments" ? (
                            <AuthorityAvatar
                              name={o.name}
                              src={o.photoUrl}
                              size={32}
                              className="rounded-lg"
                            />
                          ) : o.photoUrl ? (
                            <img
                              src={o.photoUrl}
                              alt=""
                              className="h-8 w-8 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-tint)] text-primary">
                              <User size={14} />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
                              {o.name}
                            </span>
                            <span className="block truncate text-xs text-[var(--text-muted)]">
                              {o.subtitle}
                            </span>
                          </span>
                          {selected?.id === o.id && (
                            <Check size={16} className="text-primary" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>

            {selected && (
              <p className="text-xs text-[var(--text-muted)]">
                Signing in as{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {selected.name}
                </span>{" "}
                · {selected.subtitle}
              </p>
            )}

            <div>
              <label
                htmlFor="authority-code"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]"
              >
                Access code
              </label>
              <input
                id="authority-code"
                type="password"
                autoComplete="off"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError(null);
                }}
                placeholder="Enter your code"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition-all placeholder:text-[var(--text-muted)] focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
            </div>

            {error && (
              <p className="text-sm font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!selected || !code.trim() || pending}
              className="w-full rounded-xl bg-gradient-to-r from-primary to-green-600 py-3 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {pending ? "Verifying..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
