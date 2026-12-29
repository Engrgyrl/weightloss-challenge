"use client";

import { useShell } from "./AppShell";

export function LeaderboardView() {
  const { dashboard, viewer } = useShell();
  if (!dashboard) {
    return <div className="card px-6 py-10 text-muted">Loading the leaderboard…</div>;
  }

  const cards = [
    { label: "Total Pot", value: dashboard.pot.totalDisplay },
    { label: "Paid Participants", value: String(dashboard.pot.paidParticipants) },
    { label: "Weekly Drawing Prize", value: `${dashboard.pot.weeklyPrizeDisplay} × 4` },
    { label: "Final Grand Prize", value: dashboard.pot.grandPrizeDisplay },
    { label: "Next Weigh-In", value: dashboard.challenge.nextWeighInName, detail: dashboard.challenge.nextWeighInLabel },
  ];

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <article key={card.label} className="card px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{card.label}</p>
            <p className="display mt-2 text-3xl">{card.value}</p>
            {card.detail ? <p className="mt-2 text-sm text-muted">{card.detail}</p> : null}
          </article>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="display text-3xl">Leaderboard</h2>
            <p className="text-sm text-muted">Ranked by total % lost. A green badge marks a week over 1% lost. Drawing eligibility also requires a paid fee and an on-time weigh-in.</p>
          </div>
          {viewer?.isAdmin ? (
            <a
              href="/api/export/leaderboard"
              className="text-sm font-semibold text-pine underline-offset-4 hover:underline"
            >
              Download % CSV
            </a>
          ) : null}
        </div>
        {dashboard.leaderboard.length === 0 ? (
          <p className="px-5 py-10 text-muted">
            No participants yet. Refs can add names before the {dashboard.challenge.weeks[0]?.displayDate} starting weigh-in.
          </p>
        ) : (
          <>
          <div className="space-y-3 p-4 md:hidden">
            {dashboard.leaderboard.map((row) => (
              <article key={row.name} className="rounded-2xl bg-paper px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Rank {row.rank}</p>
                    <h3 className="display text-2xl">{row.name}</h3>
                  </div>
                  <p className="text-right">
                    <span className="block text-xs uppercase tracking-[0.14em] text-muted">Total</span>
                    <span className="font-semibold tabular-nums">{row.totalDisplay}</span>
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {row.weeks.map((week) => (
                    <div key={week.week} className="rounded-xl bg-card px-2 py-2 text-center">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-muted">W{week.week}</p>
                      <p className="text-[10px] text-muted">{week.dateLabel}</p>
                      <p className="mt-1 text-sm tabular-nums">
                        {week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[860px] w-full text-left text-sm">
              <thead className="bg-paper text-xs uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Name</th>
                  {dashboard.challenge.weeks.filter((week) => week.week > 0).map((week) => (
                    <th key={week.week} className="px-4 py-3">
                      <span className="block">{week.label}</span>
                      <span className="mt-1 block font-normal normal-case tracking-normal">{week.displayDate}</span>
                    </th>
                  ))}
                  <th className="px-4 py-3">Total % Lost</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.leaderboard.map((row) => (
                  <tr key={row.name} className="border-t border-line">
                    <td className="px-4 py-3 font-semibold">{row.rank}</td>
                    <td className="px-4 py-3 font-semibold">{row.name}</td>
                    {row.weeks.map((week) => (
                      <td key={week.week} className="px-4 py-3 tabular-nums">
                        {week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}
                      </td>
                    ))}
                    <td className="px-4 py-3 font-semibold tabular-nums">{row.totalDisplay}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {dashboard.drawings.map((drawing) => (
          <article key={drawing.week} className="card px-5 py-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">{drawing.label} drawing</p>
            <h3 className="display mt-1 text-2xl">{drawing.winnerName ?? "Not drawn yet"}</h3>
            <p className="mt-1 text-sm text-muted">
              {drawing.dateLabel} · {drawing.prizeDisplay}
            </p>
            <p className="mt-4 text-sm">
              Eligible:{" "}
              {drawing.qualifiedNames.length > 0 ? drawing.qualifiedNames.join(", ") : "None yet"}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
