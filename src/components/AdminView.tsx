"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type AdminParticipant, type AdminState } from "@/lib/client";
import { useShell } from "./AppShell";

const WEEK_LABELS = ["Start", "W1", "W2", "W3", "W4", "W5", "W6"];

type SettingsForm = "fee" | "refs" | "schedule";

// Unsaved edits sit on top of the loaded settings, so background refreshes never discard them.
type SettingsEdits = {
  fee?: string;
  refs?: string;
  startDate?: string;
  cutoffTime?: string;
  overrides?: Record<string, string>;
};

const FORM_FIELDS: Record<SettingsForm, Array<keyof SettingsEdits>> = {
  fee: ["fee"],
  refs: ["refs"],
  schedule: ["startDate", "cutoffTime", "overrides"],
};

type SaveStatus = { kind: "saving" | "saved" | "error"; message: string };

function SaveMessage({ status }: { status?: SaveStatus }) {
  return (
    <p
      role="status"
      className={`text-sm font-semibold ${status ? "mt-2" : ""} ${status?.kind === "error" ? "text-clay" : "text-pine"}`}
    >
      {status?.message}
    </p>
  );
}

function livePercents(person: AdminParticipant) {
  const start = person.weeks[0]?.weight ?? null;
  const weeks = person.weeks.slice(1).map((week, index) => {
    const prev = person.weeks[index]?.weight ?? null;
    if (start == null || prev == null || week.weight == null || start <= 0) return "—";
    return `${(((prev - week.weight) / start) * 100).toFixed(2)}%`;
  });
  const latest = [...person.weeks].reverse().find((week) => week.weight != null)?.weight ?? null;
  const total =
    start == null || latest == null || start <= 0 ? "—" : `${(((start - latest) / start) * 100).toFixed(2)}%`;
  return { weeks, total };
}

export function AdminView() {
  const { viewer, reload } = useShell();
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [edits, setEdits] = useState<SettingsEdits>({});
  const [saveStatus, setSaveStatus] = useState<Partial<Record<SettingsForm, SaveStatus>>>({});
  const loadCount = useRef(0);
  const appliedLoad = useRef(0);
  const [drawWeek, setDrawWeek] = useState<1 | 2 | 3 | 4>(1);
  const [eligible, setEligible] = useState<Array<{ id: string; name: string }>>([]);
  const [spinName, setSpinName] = useState("Ready");
  const [pendingWinner, setPendingWinner] = useState<{ id: string; name: string } | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const loadAdmin = useCallback(async (keepError = false) => {
    const load = ++loadCount.current;
    try {
      const data = await api<AdminState>("/api/admin/state");
      // A slow background refresh must not replace newer data loaded after a save.
      if (load > appliedLoad.current) {
        appliedLoad.current = load;
        setState(data);
      }
      if (!keepError) setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the ref panel.");
      return false;
    }
  }, []);

  useEffect(() => {
    if (viewer && !viewer.isAdmin) return;
    const start = window.setTimeout(() => void loadAdmin(true), 0);
    return () => window.clearTimeout(start);
  }, [viewer, loadAdmin]);

  useEffect(() => {
    if (!viewer?.isAdmin) return;
    void api<{ eligible: Array<{ id: string; name: string }> }>(`/api/admin/drawings/${drawWeek}`)
      .then((data) => setEligible(data.eligible))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load eligibility."));
  }, [drawWeek, viewer, state]);

  const recorded = useMemo(
    () => state?.drawings.find((item) => item.week === drawWeek) ?? null,
    [state, drawWeek],
  );

  if (viewer && !viewer.isAdmin) {
    return <div className="card px-6 py-10">This panel is for refs only.</div>;
  }
  if (!state) {
    return <div className="card px-6 py-10 text-muted">{error ?? "Loading the ref panel…"}</div>;
  }

  const fee = edits.fee ?? String(state.entryFeeDollars);
  const refs = edits.refs ?? state.weighInRefs;
  const startDate = edits.startDate ?? state.startDate;
  const cutoffTime = edits.cutoffTime ?? state.cutoffTime;
  const savedOverrides: Record<string, string> = Object.fromEntries(
    Object.entries(state.weekDateOverrides ?? {}).map(([week, date]) => [week, date ?? ""]),
  );
  const overrides: Record<string, string> = { ...savedOverrides, ...edits.overrides };

  async function refreshAll() {
    const [loaded] = await Promise.all([loadAdmin(), reload()]);
    return loaded;
  }

  function editSetting<K extends keyof SettingsEdits>(form: SettingsForm, field: K, value: SettingsEdits[K]) {
    setEdits((current) => ({ ...current, [field]: value }));
    setSaveStatus((current) => (current[form]?.kind === "saving" ? current : { ...current, [form]: undefined }));
  }

  async function saveSettings(form: SettingsForm, body: Record<string, unknown>, failure: string) {
    if (saveStatus[form]?.kind === "saving") return;
    const submitted = edits;
    setSaveStatus((current) => ({ ...current, [form]: { kind: "saving", message: "Saving…" } }));
    try {
      await api("/api/admin/settings", { method: "PATCH", body: JSON.stringify(body) });
      if (await refreshAll()) {
        setEdits((current) => {
          const next = { ...current };
          for (const field of FORM_FIELDS[form]) {
            if (next[field] === submitted[field]) delete next[field];
          }
          return next;
        });
      }
      setSaveStatus((current) => ({ ...current, [form]: { kind: "saved", message: "Saved." } }));
    } catch (err) {
      const message = err instanceof Error ? err.message : failure;
      setSaveStatus((current) => ({ ...current, [form]: { kind: "error", message } }));
    }
  }

  async function addPerson(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/admin/participants", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add participant.");
    }
  }

  async function saveWeight(person: AdminParticipant, week: number, raw: string) {
    const key = `${person.id}-${week}`;
    const value = raw.trim();
    try {
      await api("/api/admin/weigh-ins", {
        method: "PUT",
        body: JSON.stringify({
          participantId: person.id,
          week,
          weight: value === "" ? null : Number(value),
          ...(person.weeks[week]?.weight == null ? {} : { onTime: person.weeks[week].onTime }),
        }),
      });
      setDrafts((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save weight.");
    }
  }

  async function runDraw() {
    setDrawing(true);
    setPendingWinner(null);
    try {
      const result = await api<{ winner: { id: string; name: string }; eligible: Array<{ id: string; name: string }> }>(
        `/api/admin/drawings/${drawWeek}`,
        { method: "POST", body: JSON.stringify({ action: "draw" }) },
      );
      const names = result.eligible.map((person) => person.name);
      let ticks = 0;
      const timer = window.setInterval(() => {
        setSpinName(names[ticks % names.length] ?? "Drawing");
        ticks += 1;
        if (ticks > 18) {
          window.clearInterval(timer);
          setSpinName(result.winner.name);
          setPendingWinner(result.winner);
          setDrawing(false);
        }
      }, 90);
    } catch (err) {
      setDrawing(false);
      setError(err instanceof Error ? err.message : "Could not run the drawing.");
    }
  }

  return (
    <div className="space-y-6">
      {error ? <div className="card px-5 py-4 text-clay">{error}</div> : null}

      {state.participants.length === 0 ? (
        <section className="card px-6 py-6">
          <h2 className="display text-3xl">Add participants for {state.dashboard.challenge.startLabel}</h2>
          <p className="mt-2 text-muted">
            The board starts empty. Add everyone who is joining, mark the {state.dashboard.pot.entryFeeDisplay} fee when it is paid, then enter starting weights by {state.dashboard.challenge.cutoffLabel}.
          </p>
        </section>
      ) : null}

      <section className="card px-6 py-6">
        <h2 className="display text-3xl">Participants and fees</h2>
        <form onSubmit={addPerson} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Participant name"
            className="flex-1 rounded-2xl border border-line bg-white px-4 py-3"
          />
          <button className="rounded-full bg-pine px-5 py-3 font-semibold text-white">Add participant</button>
        </form>
        <div className="mt-5 space-y-3 md:hidden">
          {state.participants.map((person) => (
            <article key={person.id} className="rounded-2xl bg-paper px-4 py-4">
              <input
                defaultValue={person.name}
                className="w-full rounded-xl border border-line bg-white px-3 py-2"
                onBlur={async (event) => {
                  const next = event.target.value.trim();
                  if (!next || next === person.name) return;
                  try {
                    await api(`/api/admin/participants/${person.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ name: next }),
                    });
                    await refreshAll();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not rename participant.");
                  }
                }}
              />
              <label className="mt-3 inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={person.feePaid}
                  onChange={async (event) => {
                    await api(`/api/admin/participants/${person.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ feePaid: event.target.checked }),
                    });
                    await refreshAll();
                  }}
                />
                {state.dashboard.pot.entryFeeDisplay} fee paid
              </label>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {person.weeks.map((week) => (
                  <label key={week.week} className="rounded-xl bg-card px-2 py-2 text-center text-xs">
                    <span className="block text-muted">{WEEK_LABELS[week.week]} on time</span>
                    <span className="block text-[10px] text-muted">{state.dashboard.challenge.weeks[week.week]?.displayDate}</span>
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={week.onTime}
                      disabled={week.weight == null}
                      onChange={async (event) => {
                        await api("/api/admin/weigh-ins", {
                          method: "PUT",
                          body: JSON.stringify({
                            participantId: person.id,
                            week: week.week,
                            onTime: event.target.checked,
                          }),
                        });
                        await refreshAll();
                      }}
                    />
                  </label>
                ))}
              </div>
              <button
                className="mt-3 text-sm font-semibold text-clay"
                onClick={async () => {
                  if (!window.confirm(`Remove ${person.name}?`)) return;
                  await api(`/api/admin/participants/${person.id}`, { method: "DELETE" });
                  await refreshAll();
                }}
              >
                Remove
              </button>
            </article>
          ))}
        </div>
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="min-w-[760px] w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.14em] text-muted">
              <tr>
                <th className="py-2">Name</th>
                <th className="py-2">Fee paid</th>
                {WEEK_LABELS.map((label, index) => (
                  <th key={label} className="py-2">
                    <span className="block">{label} on time</span>
                    <span className="block font-normal normal-case tracking-normal">{state.dashboard.challenge.weeks[index]?.displayDate}</span>
                  </th>
                ))}
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {state.participants.map((person) => (
                <tr key={person.id} className="border-t border-line">
                  <td className="py-3 pr-3">
                    <input
                      defaultValue={person.name}
                      className="w-40 rounded-xl border border-line px-3 py-2"
                      onBlur={async (event) => {
                        const next = event.target.value.trim();
                        if (!next || next === person.name) return;
                        try {
                          await api(`/api/admin/participants/${person.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ name: next }),
                          });
                          await refreshAll();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Could not rename participant.");
                        }
                      }}
                    />
                  </td>
                  <td className="py-3">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={person.feePaid}
                        onChange={async (event) => {
                          await api(`/api/admin/participants/${person.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ feePaid: event.target.checked }),
                          });
                          await refreshAll();
                        }}
                      />
                      {state.dashboard.pot.entryFeeDisplay}
                    </label>
                  </td>
                  {person.weeks.map((week) => (
                    <td key={week.week} className="py-3">
                      <input
                        type="checkbox"
                        checked={week.onTime}
                        disabled={week.weight == null}
                        onChange={async (event) => {
                          await api("/api/admin/weigh-ins", {
                            method: "PUT",
                            body: JSON.stringify({
                              participantId: person.id,
                              week: week.week,
                              onTime: event.target.checked,
                            }),
                          });
                          await refreshAll();
                        }}
                      />
                    </td>
                  ))}
                  <td className="py-3">
                    <button
                      className="text-sm font-semibold text-clay"
                      onClick={async () => {
                        if (!window.confirm(`Remove ${person.name}?`)) return;
                        await api(`/api/admin/participants/${person.id}`, { method: "DELETE" });
                        await refreshAll();
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card px-6 py-6">
        <h2 className="display text-3xl">Private weigh-in entry</h2>
        <p className="mt-2 text-sm text-muted">Weights stay in this panel. Weekly % and total % update as you type.</p>
        <div className="mt-5 space-y-3 md:hidden">
          {state.participants.map((person) => {
            const previewPerson: AdminParticipant = {
              ...person,
              weeks: person.weeks.map((week) => {
                const draft = drafts[`${person.id}-${week.week}`];
                if (draft === undefined) return week;
                const parsed = draft.trim() === "" ? null : Number(draft);
                return { ...week, weight: Number.isFinite(parsed) ? parsed : week.weight };
              }),
            };
            const preview = livePercents(previewPerson);
            return (
              <article key={person.id} className="rounded-2xl bg-paper px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold">{person.name}</h3>
                  <p className="text-sm font-semibold">Total {preview.total}</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {person.weeks.map((week) => {
                    const key = `${person.id}-${week.week}`;
                    return (
                      <label key={week.week} className="text-sm">
                        <span className="text-muted">{WEEK_LABELS[week.week]} · {state.dashboard.challenge.weeks[week.week]?.displayDate}</span>
                        <input
                          inputMode="decimal"
                          value={drafts[key] ?? (week.weight == null ? "" : String(week.weight))}
                          onChange={(event) =>
                            setDrafts((current) => ({ ...current, [key]: event.target.value }))
                          }
                          onBlur={(event) => void saveWeight(person, week.week, event.target.value)}
                          className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2"
                        />
                        {week.week > 0 ? (
                          <span className="mt-1 block text-xs text-muted">{preview.weeks[week.week - 1]}</span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.14em] text-muted">
              <tr>
                <th className="py-2">Name</th>
                {WEEK_LABELS.map((label, index) => (
                  <th key={label} className="py-2">
                    <span className="block">{label}</span>
                    <span className="block font-normal normal-case tracking-normal">{state.dashboard.challenge.weeks[index]?.displayDate}</span>
                  </th>
                ))}
                <th className="py-2">Total %</th>
              </tr>
            </thead>
            <tbody>
              {state.participants.map((person) => {
                const previewPerson: AdminParticipant = {
                  ...person,
                  weeks: person.weeks.map((week) => {
                    const draft = drafts[`${person.id}-${week.week}`];
                    if (draft === undefined) return week;
                    const parsed = draft.trim() === "" ? null : Number(draft);
                    return { ...week, weight: Number.isFinite(parsed) ? parsed : week.weight };
                  }),
                };
                const preview = livePercents(previewPerson);
                return (
                  <tr key={person.id} className="border-t border-line align-top">
                    <td className="py-3 pr-3 font-semibold">{person.name}</td>
                    {person.weeks.map((week) => {
                      const key = `${person.id}-${week.week}`;
                      return (
                        <td key={week.week} className="py-3 pr-2">
                          <input
                            inputMode="decimal"
                            value={drafts[key] ?? (week.weight == null ? "" : String(week.weight))}
                            onChange={(event) =>
                              setDrafts((current) => ({ ...current, [key]: event.target.value }))
                            }
                            onBlur={(event) => void saveWeight(person, week.week, event.target.value)}
                            className="w-20 rounded-xl border border-line px-2 py-2"
                          />
                          {week.week > 0 ? (
                            <p className="mt-1 text-xs text-muted">{preview.weeks[week.week - 1]}</p>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="py-3 font-semibold">{preview.total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card px-6 py-6">
        <h2 className="display text-3xl">Weekly drawing</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {([1, 2, 3, 4] as const).map((week) => (
            <button
              key={week}
              onClick={() => {
                setDrawWeek(week);
                setPendingWinner(null);
                setSpinName("Ready");
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                drawWeek === week ? "bg-pine text-white" : "bg-paper"
              }`}
            >
              Week {week}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">
          Eligible (paid, on-time, and more than 1% lost): {eligible.length > 0 ? eligible.map((person) => person.name).join(", ") : "None yet"}
        </p>
        <div className="reel mt-4">{spinName}</div>
        <p className="mt-3 text-sm">
          Official winner: {recorded?.winnerName ?? "Not recorded"}
          {pendingWinner ? ` · pending ${pendingWinner.name}` : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            disabled={drawing || eligible.length === 0}
            onClick={() => void runDraw()}
            className="rounded-full bg-pine px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            {recorded ? "Re-draw" : "Run animated draw"}
          </button>
          <button
            disabled={!pendingWinner}
            onClick={async () => {
              if (!pendingWinner) return;
              await api(`/api/admin/drawings/${drawWeek}`, {
                method: "POST",
                body: JSON.stringify({ action: "record", winnerId: pendingWinner.id }),
              });
              setPendingWinner(null);
              await refreshAll();
            }}
            className="rounded-full bg-ink px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            Record official winner
          </button>
          <button
            onClick={async () => {
              await api(`/api/admin/drawings/${drawWeek}`, { method: "DELETE" });
              setPendingWinner(null);
              setSpinName("Ready");
              await refreshAll();
            }}
            className="rounded-full bg-paper px-5 py-3 font-semibold"
          >
            Clear winner
          </button>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card px-6 py-6">
          <h2 className="display text-3xl">Admin settings</h2>
          <form
            className="mt-4 flex gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void saveSettings("fee", { entryFeeDollars: Number(fee.trim().replace(/^\$/, "")) }, "Could not update the fee.");
            }}
          >
            <input
              value={fee}
              onChange={(event) => editSetting("fee", "fee", event.target.value)}
              className="w-28 rounded-2xl border border-line px-4 py-3"
            />
            <button className="rounded-full bg-pine px-5 py-3 font-semibold text-white">Save entry fee</button>
          </form>
          <SaveMessage status={saveStatus.fee} />
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void saveSettings("refs", { weighInRefs: refs }, "Could not update the weigh-in refs.");
            }}
          >
            <div className="flex-1">
              <label className="mb-2 block text-sm font-semibold" htmlFor="weigh-in-refs">Weigh-in refs</label>
              <input
                id="weigh-in-refs"
                value={refs}
                onChange={(event) => editSetting("refs", "refs", event.target.value)}
                placeholder="Tereasa or Leslie"
                className="w-full rounded-2xl border border-line px-4 py-3"
              />
            </div>
            <button className="rounded-full bg-ink px-5 py-3 font-semibold text-white sm:self-end">Save weigh-in refs</button>
          </form>
          <SaveMessage status={saveStatus.refs} />
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void saveSettings("schedule", {
                  startDate,
                  cutoffTime,
                  weekDateOverrides: Object.fromEntries(
                    Object.entries(overrides).filter(([, date]) => date),
                  ),
                }, "Could not update the challenge schedule.");
            }}
          >
            <label className="block text-sm font-semibold" htmlFor="challenge-start-date">Challenge start date</label>
            <input
              id="challenge-start-date"
              type="date"
              value={startDate}
              onChange={(event) => editSetting("schedule", "startDate", event.target.value)}
              className="w-full rounded-2xl border border-line px-4 py-3"
            />
            <label className="block text-sm font-semibold" htmlFor="cutoff-time">Weigh-in cutoff time (MT)</label>
            <input
              id="cutoff-time"
              type="time"
              value={cutoffTime}
              onChange={(event) => editSetting("schedule", "cutoffTime", event.target.value)}
              className="w-full rounded-2xl border border-line px-4 py-3"
            />
            <p className="text-sm text-muted">Weeks follow the start date in 7-day steps. Leave a week blank to use that date, or set one date for a holiday.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {state.dashboard.challenge.weeks.map((week) => (
                <label key={week.week} className="text-sm">
                  <span className="mb-1 block font-semibold">{week.label} override</span>
                  <input
                    type="date"
                    value={overrides[String(week.week)] ?? ""}
                    onChange={(event) =>
                      editSetting("schedule", "overrides", { ...edits.overrides, [String(week.week)]: event.target.value })
                    }
                    className="w-full rounded-2xl border border-line px-4 py-3"
                  />
                  <span className="mt-1 block text-xs text-muted">Scheduled {week.displayDate}</span>
                </label>
              ))}
            </div>
            <button className="rounded-full bg-pine px-5 py-3 font-semibold text-white">Save schedule</button>
          </form>
          <SaveMessage status={saveStatus.schedule} />
          <p className="mt-4 text-sm text-muted">
            Weigh-in refs and the schedule appear in the rules. The ref panel is unlocked with the admin password. Group viewers never receive raw weights.
          </p>
        </article>
        <article className="card px-6 py-6">
          <h2 className="display text-3xl">Backup and exports</h2>
          <p className="mt-2 text-sm text-muted">
            Every export is admin-only. The share CSV has names and percentages only. JSON and CSV backups include private weights.
          </p>
          <div className="mt-5 flex flex-col gap-3">
            <a href="/api/export/leaderboard" className="rounded-full bg-pine px-5 py-3 text-center font-semibold text-white">
              Download leaderboard % CSV
            </a>
            <a href="/api/admin/backup" className="rounded-full bg-ink px-5 py-3 text-center font-semibold text-white">
              Export full backup JSON
            </a>
            <a href="/api/admin/export" className="rounded-full bg-paper px-5 py-3 text-center font-semibold">
              Download admin backup CSV
            </a>
            <label className="rounded-full bg-paper px-5 py-3 text-center font-semibold">
              Import backup JSON
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (!window.confirm("Importing a backup replaces the current challenge data. Continue?")) return;
                  try {
                    const text = await file.text();
                    const response = await fetch("/api/admin/backup", {
                      method: "POST",
                      credentials: "same-origin",
                      headers: { "content-type": "application/json" },
                      body: text,
                    });
                    const data = (await response.json().catch(() => ({}))) as { error?: string };
                    if (!response.ok) throw new Error(data.error || "Could not import the backup.");
                    await refreshAll();
                    setEdits({});
                    setSaveStatus({});
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not import the backup.");
                  }
                }}
              />
            </label>
          </div>
        </article>
      </section>
    </div>
  );
}
