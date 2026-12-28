"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, type DashboardPayload, type ViewerInfo } from "@/lib/client";

type ShellContextValue = {
  viewer: ViewerInfo | null;
  dashboard: DashboardPayload | null;
  error: string | null;
  reload: () => Promise<void>;
};

const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell() {
  const value = useContext(ShellContext);
  if (!value) throw new Error("Shell context missing");
  return value;
}

const NAV = [
  { href: "/", label: "Leaderboard" },
  { href: "/winners", label: "Weekly Winners" },
  { href: "/rules", label: "Rules" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      const data = await api<DashboardPayload>("/api/dashboard");
      setDashboard(data);
      setViewer(data.viewer);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the challenge.");
    }
  }

  useEffect(() => {
    const start = window.setTimeout(() => void reload(), 0);
    const timer = window.setInterval(() => void reload(), 8000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, []);

  const value = useMemo(
    () => ({ viewer, dashboard, error, reload }),
    [viewer, dashboard, error],
  );

  const links = viewer?.isAdmin ? [...NAV, { href: "/admin", label: "Ref Panel" }] : NAV;

  return (
    <ShellContext.Provider value={value}>
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="card mb-6 overflow-hidden">
          <div className="flex flex-col gap-5 px-5 py-6 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pine">Team challenge</p>
              <h1 className="display mt-2 text-4xl leading-none sm:text-5xl">6-Week Weightloss Challenge</h1>
              <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
                Tuesday weigh-ins from Jan 5 to Feb 16, 2027. Percentages stay public. Raw weights stay with the refs.
              </p>
            </div>
            <div className="rounded-2xl bg-paper px-4 py-3 text-sm">
              <p className="font-semibold">{viewer?.name ?? "Loading team view…"}</p>
              <p className="text-muted">
                {viewer?.isAdmin ? "Ref / admin access" : "Participant view"}
                {viewer?.simulated ? " · simulated local viewer" : ""}
              </p>
            </div>
          </div>
          <nav className="flex flex-wrap gap-2 border-t border-line px-4 py-3 sm:px-6">
            {links.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                    active ? "bg-pine text-white" : "bg-paper text-ink hover:bg-paper-2"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </header>
        {error ? (
          <div className="card mb-6 px-5 py-4 text-clay">{error}</div>
        ) : null}
        <main className="flex-1 pb-10">{children}</main>
      </div>
    </ShellContext.Provider>
  );
}
