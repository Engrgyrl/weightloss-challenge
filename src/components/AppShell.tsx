"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, type DashboardPayload, type SessionInfo, type ViewerInfo } from "@/lib/client";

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
  { href: "/share", label: "Share" },
];

function PasswordGate({
  title,
  detail,
  fieldLabel,
  adminOnly,
  onUnlocked,
}: {
  title: string;
  detail: string;
  fieldLabel: string;
  adminOnly: boolean;
  onUnlocked: (isAdmin: boolean) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-8">
      <section className="card px-5 py-7 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pine">6-Week Weightloss Challenge</p>
        <h1 className="display mt-3 text-4xl leading-none">{title}</h1>
        <p className="mt-3 text-sm text-muted">{detail}</p>
        <form
          className="mt-6 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const result = await api<{ ok: true; isAdmin: boolean }>("/api/unlock", {
                method: "POST",
                body: JSON.stringify(adminOnly ? { code, role: "admin" } : { code }),
              });
              setCode("");
              await onUnlocked(result.isAdmin);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unlock.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block text-sm font-semibold" htmlFor="access-code">
            {fieldLabel}
          </label>
          <input
            id="access-code"
            type="password"
            autoComplete="current-password"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-full rounded-2xl border border-line px-4 py-3 text-base"
          />
          {error ? <p className="text-sm text-clay">{error}</p> : null}
          <button
            disabled={busy || code.trim() === ""}
            className="w-full rounded-full bg-pine px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Checking…" : "Unlock"}
          </button>
        </form>
      </section>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadSession() {
    const data = await api<SessionInfo>("/api/session");
    setSession(data);
    return data;
  }

  async function reload() {
    try {
      const current = await loadSession();
      if (!current.unlocked) {
        setDashboard(null);
        setViewer(null);
        setError(null);
        return;
      }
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
    const onShow = () => void reload();
    window.addEventListener("pageshow", onShow);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  const value = useMemo(
    () => ({ viewer, dashboard, error, reload }),
    [viewer, dashboard, error],
  );

  async function logOut() {
    try {
      await api("/api/unlock", { method: "DELETE" });
      setSession({ ready: true, unlocked: false, isAdmin: false });
      setDashboard(null);
      setViewer(null);
      setError(null);
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log out.");
    }
  }

  async function showParticipantView() {
    try {
      await api("/api/session", { method: "POST", body: JSON.stringify({ role: "viewer" }) });
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch to the participant view.");
    }
  }

  if (!session) {
    return (
      <div className="px-4 py-10 text-center text-muted">
        {error ?? "Loading…"}
      </div>
    );
  }

  if (!session.ready) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center px-4">
        <div className="card px-6 py-8">This challenge is locked until its access codes are configured.</div>
      </div>
    );
  }

  if (!session.unlocked) {
    return (
      <PasswordGate
        title="Enter the password"
        detail="Use the group password for the participant view, or the admin password for the ref panel."
        fieldLabel="Password"
        adminOnly={false}
        onUnlocked={async (isAdmin) => {
          if (isAdmin) {
            window.location.assign("/admin");
            return;
          }
          if (pathname === "/admin") {
            window.location.assign("/");
            return;
          }
          await reload();
        }}
      />
    );
  }

  if (pathname === "/admin" && !session.isAdmin) {
    return (
      <PasswordGate
        title="Ref panel"
        detail="The admin password is required to open participant weights, fees, weigh-ins, drawings, and backups."
        fieldLabel="Admin password"
        adminOnly={true}
        onUnlocked={async () => {
          await reload();
        }}
      />
    );
  }

  const links = session.isAdmin ? [...NAV, { href: "/admin", label: "Ref Panel" }] : NAV;

  return (
    <ShellContext.Provider value={value}>
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="card mb-6 overflow-hidden">
          <div className="flex flex-col gap-5 px-5 py-6 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pine">Group challenge</p>
              <h1 className="display mt-2 text-4xl leading-none sm:text-5xl">6-Week Weightloss Challenge</h1>
              <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
                {dashboard
                  ? `Weigh-ins from ${dashboard.challenge.startLabel} to ${dashboard.challenge.endLabel}, due by ${dashboard.challenge.cutoffLabel}. Percentages stay visible. Raw weights stay with the refs.`
                  : "Percentages stay visible. Raw weights stay with the refs."}
              </p>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl bg-paper px-4 py-3 text-sm">
              <div>
                <p className="font-semibold">{session.isAdmin ? "Ref access" : "Participant view"}</p>
                <p className="text-muted">{session.isAdmin ? "Weights are visible here only" : "Names and percentages only"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {session.isAdmin ? (
                  <button
                    className="rounded-full bg-card px-4 py-2 font-semibold"
                    onClick={() => void showParticipantView()}
                  >
                    Participant view
                  </button>
                ) : (
                  <Link href="/admin" className="rounded-full bg-card px-4 py-2 font-semibold">
                    Ref login
                  </Link>
                )}
                <button
                  className="rounded-full bg-pine px-4 py-2 font-semibold text-white"
                  onClick={() => void logOut()}
                >
                  Log out
                </button>
              </div>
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
            {!session.isAdmin ? (
              <Link
                href="/admin"
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                  pathname === "/admin" ? "bg-pine text-white" : "bg-paper text-ink hover:bg-paper-2"
                }`}
              >
                Ref login
              </Link>
            ) : null}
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
