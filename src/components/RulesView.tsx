"use client";

import { useShell } from "./AppShell";

export function RulesView() {
  const { dashboard } = useShell();
  if (!dashboard) {
    return <div className="card px-6 py-10 text-lg text-ink">Loading the rules…</div>;
  }

  return (
    <section className="card px-6 py-7">
      <h2 className="display text-4xl">Rules</h2>
      <p className="mt-3 max-w-3xl text-lg text-ink">
        The entry fee is {dashboard.pot.entryFeeDisplay}. Weeks 1–4 have a drawing for {dashboard.pot.weeklyPrizeDisplay}. The overall winner gets {dashboard.pot.grandPrizeDisplay}.
      </p>
      <ol className="mt-6 space-y-3">
        {dashboard.rules.map((rule, index) => (
          <li key={rule} className="flex gap-4 rounded-2xl bg-paper px-4 py-3 text-lg text-ink">
            <span className="display text-2xl text-pine">{index + 1}</span>
            <span className="pt-1">{rule}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
