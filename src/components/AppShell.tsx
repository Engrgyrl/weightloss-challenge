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

const PARTICIPANT_NAV = [
  { href: "/", label: "Leaderboard" },
  { href: "/rules", label: "Rules" },
];

const ADMIN_NAV = [
  { href: "/", label: "Leaderboard" },
  { href: "/winners", label: "Weekly Winners" },
  { href: "/rules", label: "Rules" },
  { href: "/share", label: "Share" },
  { href: "/admin", label: "Ref Panel" },
];

function PasswordField({
  id,
  value,
  onChange,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex gap-2">
      <input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={className}
      />
      <button
        type="button"
        className="shrink-0 rounded-2xl border border-line px-4 font-semibold text-ink"
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

function ParticipantPasswordGate({
  onUnlocked,
}: {
  onUnlocked: (isAdmin: boolean) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-8">
      <section className="card px-5 py-7 sm:px-8">
        <h1 className="display text-4xl leading-none">Enter the password</h1>
        <p className="mt-3 text-lg text-ink">Type the password you were given, then tap Sign in.</p>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const result = await api<{ ok: true; isAdmin: boolean }>("/api/unlock", {
                method: "POST",
                body: JSON.stringify({ code }),
              });
              setCode("");
              await onUnlocked(result.isAdmin);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block text-lg font-semibold" htmlFor="access-code">
            Password
          </label>
          <PasswordField
            id="access-code"
            value={code}
            onChange={setCode}
            className="w-full rounded-2xl border border-line px-4 py-3 text-lg"
          />
          {error ? <p className="text-base text-clay">{error}</p> : null}
          <button
            disabled={busy}
            className="w-full rounded-full bg-pine px-5 py-3 text-lg font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Checking…" : "Sign in"}
          </button>
        </form>
      </section>
    </div>
  );
}

function AdminPasswordGate({ onUnlocked }: { onUnlocked: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-8">
      <section className="card px-5 py-7 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pine">6-Week Weightloss Challenge</p>
        <h1 className="display mt-3 text-4xl leading-none">Ref panel</h1>
        <p className="mt-3 text-sm text-muted">
          The admin password is required to open participant weights, fees, weigh-ins, drawings, and backups.
        </p>
        <form
          className="mt-6 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await api<{ ok: true; isAdmin: boolean }>("/api/unlock", {
                method: "POST",
                body: JSON.stringify({ code, role: "admin" }),
              });
              setCode("");
              await onUnlocked();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not unlock.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block text-sm font-semibold" htmlFor="access-code">
            Admin password
          </label>
          <PasswordField
            id="access-code"
            value={code}
            onChange={setCode}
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
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("pageshow", onShow);
    window.addEventListener("focus", onShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("focus", onShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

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
      <div className="px-4 py-10 text-center text-lg text-ink">
        {error ?? "Loading…"}
      </div>
    );
  }

  if (!session.ready) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center px-4">
        <div className="card px-6 py-8 text-lg">This challenge is not ready yet.</div>
      </div>
    );
  }

  if (!session.unlocked) {
    return (
      <ParticipantPasswordGate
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
      <AdminPasswordGate
        onUnlocked={async () => {
          await reload();
        }}
      />
    );
  }

  if (!session.isAdmin) {
    return (
      <ShellContext.Provider value={value}>
        <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6">
          <header className="mb-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="display text-4xl leading-none sm:text-5xl">6-Week Weightloss Challenge</h1>
                {dashboard ? (
                  <p className="mt-2 text-lg text-ink">
                    {dashboard.challenge.startLabel} to {dashboard.challenge.endLabel}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-base">
                <Link href="/admin" className="text-sm text-ink underline-offset-4 hover:underline">
                  Ref login
                </Link>
                <button className="text-sm text-ink underline-offset-4 hover:underline" onClick={() => void logOut()}>
                  Log out
                </button>
              </div>
            </div>
            <nav className="mt-4 flex flex-wrap gap-2">
              {PARTICIPANT_NAV.map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`whitespace-nowrap rounded-full px-5 py-2 text-lg font-semibold ${
                      active ? "bg-pine text-white" : "bg-card text-ink"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </header>
          {error ? (
            <div className="card mb-6 px-5 py-4 text-lg text-clay">{error}</div>
          ) : null}
          <main className="flex-1 pb-10">{children}</main>
        </div>
      </ShellContext.Provider>
    );
  }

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
                <p className="font-semibold">Ref access</p>
                <p className="text-muted">Weights are visible here only</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="rounded-full bg-card px-4 py-2 font-semibold"
                  onClick={() => void showParticipantView()}
                >
                  Participant view
                </button>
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
            {ADMIN_NAV.map((link) => {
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
