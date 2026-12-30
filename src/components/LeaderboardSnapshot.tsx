import type { DashboardPayload } from "@/lib/client";

export function LeaderboardSnapshot({ dashboard }: { dashboard: DashboardPayload }) {
  return (
    <section id="leaderboard-snapshot" className="rounded-2xl border border-line bg-card px-4 py-5">
      <p className="text-sm font-semibold text-pine">6-Week Weightloss Challenge</p>
      <h3 className="display mt-1 text-3xl">Leaderboard snapshot</h3>
      <p className="mt-2 text-base text-ink">
        {dashboard.challenge.startLabel} to {dashboard.challenge.endLabel}. Names and percentages only.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Total pot", dashboard.pot.totalDisplay],
          ["Paid", String(dashboard.pot.paidParticipants)],
          ["Weekly prize", dashboard.pot.weeklyPrizeDisplay],
          ["Grand prize", dashboard.pot.grandPrizeDisplay],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl bg-paper px-4 py-3">
            <p className="text-sm font-semibold text-ink">{label}</p>
            <p className="display mt-1 text-2xl">{value}</p>
          </article>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {dashboard.leaderboard.map((row) => (
          <article key={row.name} className="rounded-2xl bg-paper px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-lg font-semibold">
                {row.rank}. {row.name}
              </p>
              <p className="text-lg font-semibold tabular-nums">{row.totalDisplay}</p>
            </div>
            <p className="mt-2 text-base text-ink">
              {row.weeks.map((week) => `W${week.week} ${week.display}`).join(" · ")}
            </p>
          </article>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {dashboard.drawings.map((drawing) => (
          <article key={drawing.week} className="rounded-2xl bg-paper px-4 py-3">
            <p className="text-sm font-semibold">{drawing.label} winner</p>
            <p className="display mt-1 text-2xl">{drawing.winnerName ?? "Not drawn yet"}</p>
            <p className="text-sm text-ink">Prize {drawing.prizeDisplay}</p>
          </article>
        ))}
      </div>
      <article className="mt-3 rounded-2xl bg-paper px-4 py-3">
        <p className="text-sm font-semibold">Overall winner</p>
        <p className="display mt-1 text-2xl">
          {dashboard.overall.ready ? dashboard.overall.winnerNames.join(" and ") : "Waiting for the final weigh-in"}
        </p>
        <p className="text-sm text-ink">Prize {dashboard.overall.prizeDisplay}</p>
      </article>
    </section>
  );
}
