"use client";

import { useShell } from "./AppShell";

export function LeaderboardView() {
  const { dashboard } = useShell();
  if (!dashboard) {
    return <div className="card px-6 py-10 text-lg text-ink">Loading the leaderboard…</div>;
  }

  return (
    <div className="space-y-6">
      <section className="card px-5 py-5 sm:px-6">
        <h2 className="display text-4xl">Leaderboard</h2>
        <p className="mt-2 text-lg text-ink">
          Pot {dashboard.pot.totalDisplay}. Weekly prize {dashboard.pot.weeklyPrizeDisplay}. Grand prize {dashboard.pot.grandPrizeDisplay}.
        </p>
        <p className="mt-2 text-base text-ink">
          Next weigh-in: {dashboard.challenge.nextWeighInName}, {dashboard.challenge.nextWeighInLabel}.
        </p>
        <p className="mt-3 text-base text-ink">Green means that person is in that week&apos;s drawing.</p>
      </section>

      <section className="card overflow-hidden">
        {dashboard.leaderboard.length === 0 ? (
          <p className="px-5 py-10 text-lg text-ink">No one is on the leaderboard yet.</p>
        ) : (
          <>
            <div className="space-y-4 p-4 md:hidden">
              {dashboard.leaderboard.map((row) => (
                <article key={row.name} className="rounded-2xl bg-paper px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-ink">Rank {row.rank}</p>
                      <h3 className="display text-3xl leading-tight">{row.name}</h3>
                    </div>
                    <p className="text-right">
                      <span className="block text-base font-semibold text-ink">Total lost</span>
                      <span className="text-2xl font-semibold tabular-nums">{row.totalDisplay}</span>
                    </p>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {row.weeks.map((week) => (
                      <div key={week.week} className="rounded-xl bg-card px-2 py-3 text-center">
                        <p className="text-sm font-semibold text-ink">Week {week.week}</p>
                        <p className="mt-1 text-lg tabular-nums">
                          {week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-[860px] w-full text-left text-base">
                <thead className="bg-paper text-ink">
                  <tr>
                    <th className="px-4 py-3 text-lg">Rank</th>
                    <th className="px-4 py-3 text-lg">Name</th>
                    {dashboard.challenge.weeks.filter((week) => week.week > 0).map((week) => (
                      <th key={week.week} className="px-4 py-3">
                        <span className="block text-base font-semibold">{week.label}</span>
                        <span className="mt-1 block text-sm font-normal">{week.displayDate}</span>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-lg">Total % lost</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.leaderboard.map((row) => (
                    <tr key={row.name} className="border-t border-line">
                      <td className="px-4 py-4 text-xl font-semibold">{row.rank}</td>
                      <td className="px-4 py-4 text-xl font-semibold">{row.name}</td>
                      {row.weeks.map((week) => (
                        <td key={week.week} className="px-4 py-4 text-lg tabular-nums">
                          {week.qualified ? <span className="badge-qualify">{week.display}</span> : week.display}
                        </td>
                      ))}
                      <td className="px-4 py-4 text-xl font-semibold tabular-nums">{row.totalDisplay}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="card px-5 py-5 sm:px-6">
        <h2 className="display text-3xl">Winners</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {dashboard.drawings.map((drawing) => (
            <article key={drawing.week} className="rounded-2xl bg-paper px-4 py-4">
              <p className="text-base font-semibold text-ink">{drawing.label}</p>
              <h3 className="display mt-1 text-2xl">{drawing.winnerName ?? "Not drawn yet"}</h3>
              <p className="mt-1 text-base text-ink">Prize {drawing.prizeDisplay}</p>
            </article>
          ))}
        </div>
        <article className="mt-3 rounded-2xl bg-paper px-4 py-4">
          <p className="text-base font-semibold text-ink">Overall winner</p>
          <h3 className="display mt-1 text-2xl">
            {dashboard.overall.ready ? dashboard.overall.winnerNames.join(" and ") : "Waiting for the final weigh-in"}
          </h3>
          <p className="mt-1 text-base text-ink">Prize {dashboard.overall.prizeDisplay}</p>
        </article>
      </section>
    </div>
  );
}
