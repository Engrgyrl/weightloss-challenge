"use client";

import { useState } from "react";
import { useShell } from "./AppShell";

export function ShareView() {
  const { dashboard, viewer } = useShell();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!dashboard) {
    return <div className="card px-6 py-10 text-muted">Loading the share view…</div>;
  }

  async function exportPng() {
    setBusy(true);
    setError(null);
    try {
      const node = document.getElementById("share-board");
      if (!node) throw new Error("Share board is not ready.");
      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(node, { backgroundColor: "#fffdf8", scale: 2 });
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = "challenge-share.png";
      link.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export the share image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {viewer?.isAdmin ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            disabled={busy}
            onClick={() => void exportPng()}
            className="rounded-full bg-pine px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Saving PNG…" : "Export share PNG"}
          </button>
          <a
            href="/api/export/leaderboard"
            className="rounded-full bg-ink px-5 py-3 text-center font-semibold text-white"
          >
            Export share CSV
          </a>
        </div>
      ) : null}
      {error ? <p className="text-sm text-clay">{error}</p> : null}
      <section id="share-board" className="card px-4 py-5 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pine">Group share view</p>
        <h2 className="display mt-2 text-3xl sm:text-4xl">6-Week Weightloss Challenge</h2>
        <p className="mt-2 text-sm text-muted">
          {dashboard.challenge.startLabel} to {dashboard.challenge.endLabel}. Names and percentages only.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Total pot", dashboard.pot.totalDisplay],
            ["Paid participants", String(dashboard.pot.paidParticipants)],
            ["Weekly prize", dashboard.pot.weeklyPrizeDisplay],
            ["Grand prize", dashboard.pot.grandPrizeDisplay],
          ].map(([label, value]) => (
            <article key={label} className="rounded-2xl bg-paper px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
              <p className="display mt-1 text-2xl">{value}</p>
            </article>
          ))}
        </div>
        <div className="mt-5 space-y-3 md:hidden">
          {dashboard.leaderboard.length === 0 ? <p className="text-muted">No participants yet.</p> : null}
          {dashboard.leaderboard.map((row) => (
            <article key={row.name} className="rounded-2xl bg-paper px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Rank {row.rank}</p>
                  <h3 className="display text-2xl">{row.name}</h3>
                </div>
                <p className="font-semibold tabular-nums">{row.totalDisplay}</p>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {row.weeks.map((week) => (
                  <div key={week.week} className="rounded-xl bg-card px-2 py-2 text-center text-sm tabular-nums">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-muted">W{week.week}</p>
                    <p className="text-[10px] text-muted">{week.dateLabel}</p>
                    <p className="mt-1">{week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}</p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="min-w-[760px] w-full text-left text-sm">
            <thead className="bg-paper text-xs uppercase tracking-[0.14em] text-muted">
              <tr>
                <th className="px-3 py-3">Rank</th>
                <th className="px-3 py-3">Name</th>
                {dashboard.challenge.weeks.filter((week) => week.week > 0).map((week) => (
                  <th key={week.week} className="px-3 py-3">
                    <span className="block">{week.shortLabel}</span>
                    <span className="mt-1 block font-normal normal-case tracking-normal">{week.displayDate}</span>
                  </th>
                ))}
                <th className="px-3 py-3">Total %</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.leaderboard.length === 0 ? (
                <tr>
                  <td className="px-3 py-6 text-muted" colSpan={9}>No participants yet.</td>
                </tr>
              ) : (
                dashboard.leaderboard.map((row) => (
                  <tr key={row.name} className="border-t border-line">
                    <td className="px-3 py-3 font-semibold">{row.rank}</td>
                    <td className="px-3 py-3 font-semibold">{row.name}</td>
                    {row.weeks.map((week) => (
                      <td key={week.week} className="px-3 py-3 tabular-nums">
                        {week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}
                      </td>
                    ))}
                    <td className="px-3 py-3 font-semibold tabular-nums">{row.totalDisplay}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {dashboard.drawings.map((drawing) => (
            <article key={drawing.week} className="rounded-2xl bg-paper px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">{drawing.label} drawing</p>
              <h3 className="display mt-1 text-2xl">{drawing.winnerName ?? "Not drawn yet"}</h3>
              <p className="mt-1 text-sm text-muted">{drawing.dateLabel} · {drawing.prizeDisplay}</p>
            </article>
          ))}
        </div>
        <article className="mt-4 rounded-2xl bg-paper px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Overall winner</p>
          <h3 className="display mt-1 text-2xl">
            {dashboard.overall.ready ? dashboard.overall.winnerNames.join(" & ") : "Waiting on the final weigh-in"}
          </h3>
          <p className="mt-1 text-sm text-muted">Prize {dashboard.overall.prizeDisplay}</p>
        </article>
      </section>
    </div>
  );
}
