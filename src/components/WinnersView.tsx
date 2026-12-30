"use client";

import { useShell } from "./AppShell";

export function WinnersView() {
  const { dashboard } = useShell();
  if (!dashboard) {
    return <div className="card px-6 py-10 text-muted">Loading weekly winners…</div>;
  }

  return (
    <div className="space-y-6">
      <section className="card px-6 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">Week 6 overall</p>
        <h2 className="display mt-2 text-4xl">
          {dashboard.overall.ready ? dashboard.overall.winnerNames.join(" & ") : "Waiting on the final weigh-in"}
        </h2>
        <p className="mt-2 text-muted">
          Grand prize {dashboard.overall.prizeDisplay} · highest total % lost among paid, on-time finalists.
        </p>
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        {dashboard.drawings.map((drawing) => (
          <article key={drawing.week} className="card px-6 py-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-pine">{drawing.label}</p>
            <h3 className="display mt-2 text-3xl">{drawing.winnerName ?? "Drawing pending"}</h3>
            <p className="mt-2 text-sm text-muted">
              {drawing.dateLabel} · prize {drawing.prizeDisplay}
            </p>
            <div className="mt-5">
              <p className="text-sm font-semibold">Eligible this week</p>
              {drawing.qualifiedNames.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No one has qualified yet.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {drawing.qualifiedNames.map((name) => (
                    <li key={name} className="rounded-full bg-paper px-3 py-1 text-sm font-medium">
                      {name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
