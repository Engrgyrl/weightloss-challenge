"use client";

import { useShell } from "./AppShell";

export function RulesView() {
  const { dashboard } = useShell();
  if (!dashboard) {
    return <div className="card px-6 py-10 text-muted">Loading the rules…</div>;
  }

  return (
    <section className="card px-6 py-7">
      <h2 className="display text-4xl">Challenge rules</h2>
      <p className="mt-3 max-w-3xl text-muted">
        Entry fee {dashboard.pot.entryFeeDisplay} per participant, due before the first weigh-in. Weekly drawings use 10% of the pot in Weeks 1–4. The overall winner takes the remaining 60%.
      </p>
      <ol className="mt-6 space-y-3">
        {dashboard.rules.map((rule, index) => (
          <li key={rule} className="flex gap-4 rounded-2xl bg-paper px-4 py-3">
            <span className="display text-2xl text-pine">{index + 1}</span>
            <span className="pt-1">{rule}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
