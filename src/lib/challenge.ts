export const TIME_ZONE = "America/Denver";
export const CHALLENGE_NAME = "6-Week Weightloss Challenge";
export const DEFAULT_ENTRY_FEE_CENTS = 2000;
export const QUALIFYING_WEEKLY_PERCENT = 1;

export type WeekNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ChallengeWeek = {
  week: WeekNumber;
  label: string;
  shortLabel: string;
  date: string;
  displayDate: string;
  drawing: boolean;
  overall: boolean;
};

export const WEEKS: ChallengeWeek[] = [
  {
    week: 0,
    label: "Starting Weight",
    shortLabel: "Start",
    date: "2027-01-05",
    displayDate: "Tue, Jan 5, 2027",
    drawing: false,
    overall: false,
  },
  {
    week: 1,
    label: "Week 1",
    shortLabel: "W1",
    date: "2027-01-12",
    displayDate: "Tue, Jan 12, 2027",
    drawing: true,
    overall: false,
  },
  {
    week: 2,
    label: "Week 2",
    shortLabel: "W2",
    date: "2027-01-19",
    displayDate: "Tue, Jan 19, 2027",
    drawing: true,
    overall: false,
  },
  {
    week: 3,
    label: "Week 3",
    shortLabel: "W3",
    date: "2027-01-26",
    displayDate: "Tue, Jan 26, 2027",
    drawing: true,
    overall: false,
  },
  {
    week: 4,
    label: "Week 4",
    shortLabel: "W4",
    date: "2027-02-02",
    displayDate: "Tue, Feb 2, 2027",
    drawing: true,
    overall: false,
  },
  {
    week: 5,
    label: "Week 5",
    shortLabel: "W5",
    date: "2027-02-09",
    displayDate: "Tue, Feb 9, 2027",
    drawing: false,
    overall: false,
  },
  {
    week: 6,
    label: "Week 6 (Final)",
    shortLabel: "W6",
    date: "2027-02-16",
    displayDate: "Tue, Feb 16, 2027",
    drawing: false,
    overall: true,
  },
];

export const DRAWING_WEEKS = [1, 2, 3, 4] as const;

export type WeighInRecord = {
  week: WeekNumber;
  weight: number;
  onTime: boolean;
};

export type ParticipantRecord = {
  id: string;
  name: string;
  feePaid: boolean;
  weighIns: WeighInRecord[];
};

export function parseWeight(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

export function roundPercent(value: number | null): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 10000) / 10000;
}

function hundredths(weight: number): number {
  return Math.round(weight * 100);
}

export function weeklyPercentLost(
  startingWeight: number | null,
  previousWeight: number | null,
  currentWeight: number | null,
): number | null {
  if (startingWeight == null || previousWeight == null || currentWeight == null) return null;
  if (startingWeight <= 0) return null;
  return roundPercent(((previousWeight - currentWeight) / startingWeight) * 100);
}

export function totalPercentLost(
  startingWeight: number | null,
  latestWeight: number | null,
): number | null {
  if (startingWeight == null || latestWeight == null) return null;
  if (startingWeight <= 0) return null;
  return roundPercent(((startingWeight - latestWeight) / startingWeight) * 100);
}

export function lostMoreThanOnePercent(
  startingWeight: number | null,
  previousWeight: number | null,
  currentWeight: number | null,
): boolean {
  if (startingWeight == null || previousWeight == null || currentWeight == null) return false;
  if (startingWeight <= 0) return false;
  const start = hundredths(startingWeight);
  const previous = hundredths(previousWeight);
  const current = hundredths(currentWeight);
  return (previous - current) * 100 > start;
}

export function formatPercent(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}%`;
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function weightForWeek(participant: ParticipantRecord, week: WeekNumber): number | null {
  return participant.weighIns.find((row) => row.week === week)?.weight ?? null;
}

export function onTimeForWeek(participant: ParticipantRecord, week: WeekNumber): boolean {
  return participant.weighIns.find((row) => row.week === week)?.onTime ?? false;
}

export function latestEnteredWeight(participant: ParticipantRecord): number | null {
  const entered = [...participant.weighIns].sort((a, b) => a.week - b.week);
  return entered.length === 0 ? null : entered[entered.length - 1].weight;
}

export function weeklyPercents(participant: ParticipantRecord): Array<number | null> {
  const start = weightForWeek(participant, 0);
  return ([1, 2, 3, 4, 5, 6] as WeekNumber[]).map((week) =>
    weeklyPercentLost(start, weightForWeek(participant, (week - 1) as WeekNumber), weightForWeek(participant, week)),
  );
}

export function participantTotalPercent(participant: ParticipantRecord): number | null {
  return totalPercentLost(weightForWeek(participant, 0), latestEnteredWeight(participant));
}

export function qualifiesForDrawing(participant: ParticipantRecord, week: 1 | 2 | 3 | 4): boolean {
  if (!participant.feePaid) return false;
  if (!onTimeForWeek(participant, week)) return false;
  return lostMoreThanOnePercent(
    weightForWeek(participant, 0),
    weightForWeek(participant, (week - 1) as WeekNumber),
    weightForWeek(participant, week),
  );
}

export function qualifiesForOverall(participant: ParticipantRecord): boolean {
  if (!participant.feePaid) return false;
  if (weightForWeek(participant, 0) == null) return false;
  if (weightForWeek(participant, 6) == null) return false;
  if (!onTimeForWeek(participant, 6)) return false;
  return participantTotalPercent(participant) != null;
}

export function potBreakdown(paidCount: number, entryFeeCents: number) {
  const totalCents = paidCount * entryFeeCents;
  const weeklyPrizeCents = Math.round(totalCents * 0.1);
  const weeklyPrizeTotalCents = weeklyPrizeCents * 4;
  const grandPrizeCents = totalCents - weeklyPrizeTotalCents;
  return { totalCents, weeklyPrizeCents, weeklyPrizeTotalCents, grandPrizeCents };
}

type ZonedNow = {
  date: string;
  minutes: number;
};

export function mountainNow(now = new Date()): ZonedNow {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${read("year")}-${read("month")}-${read("day")}`,
    minutes: Number(read("hour")) * 60 + Number(read("minute")),
  };
}

export function cutoffPassed(weekDate: string, now = new Date()): boolean {
  const current = mountainNow(now);
  if (current.date > weekDate) return true;
  if (current.date < weekDate) return false;
  return current.minutes > 12 * 60;
}

export function nextWeighIn(now = new Date()): {
  week: ChallengeWeek | null;
  complete: boolean;
  cutoffLabel: string;
} {
  const upcoming = WEEKS.find((week) => !cutoffPassed(week.date, now)) ?? null;
  if (!upcoming) {
    return {
      week: null,
      complete: true,
      cutoffLabel: "Challenge complete",
    };
  }
  return {
    week: upcoming,
    complete: false,
    cutoffLabel: `${upcoming.displayDate} · 12:00 PM noon MT`,
  };
}

export function rankParticipants<T extends { name: string; totalPercent: number | null }>(rows: T[]): Array<T & { rank: number }> {
  const sorted = [...rows].sort((a, b) => {
    if (a.totalPercent == null && b.totalPercent == null) return a.name.localeCompare(b.name);
    if (a.totalPercent == null) return 1;
    if (b.totalPercent == null) return -1;
    if (b.totalPercent !== a.totalPercent) return b.totalPercent - a.totalPercent;
    return a.name.localeCompare(b.name);
  });
  let lastPercent: number | null | undefined;
  let lastRank = 0;
  return sorted.map((row, index) => {
    const rank = row.totalPercent != null && row.totalPercent === lastPercent ? lastRank : index + 1;
    lastPercent = row.totalPercent;
    lastRank = rank;
    return { ...row, rank };
  });
}

export const DEFAULT_WEIGH_IN_REFS = "Tereasa or Leslie";

export function challengeRules(weighInRefs: string = DEFAULT_WEIGH_IN_REFS): string[] {
  const refs = weighInRefs.trim() || DEFAULT_WEIGH_IN_REFS;
  return [
  "The challenge runs from Tuesday, Jan 5, 2027 through Tuesday, Feb 16, 2027.",
  "The entry fee is due before the first weigh-in. The default fee is $20 and can be updated by a ref.",
  `Weigh in each Tuesday by 12:00 PM noon MT with ${refs}`,
  "Use the same scale each week.",
  "Starting weight is recorded on Tue, Jan 5, 2027.",
  "Weeks 1–4 each hold a weekly drawing worth 10% of the total pot.",
  "To qualify for a weekly drawing, a participant must have paid the entry fee, weighed in by Tuesday noon, and lost strictly more than 1% that week.",
  "Week 5 has no weekly drawing. It is the final stretch before the last weigh-in.",
  "The Week 6 overall winner receives the remainder of the pot (60%) for the highest total % lost among paid participants with an on-time final weigh-in.",
  "Weekly % lost for Week n is (previous week weight − Week n weight) ÷ starting weight × 100.",
  "Total % lost is (starting weight − latest entered weight) ÷ starting weight × 100.",
  "Raw weights stay private to the refs. The team leaderboard shows names and percentages only.",
  ];
}
