import {
  DRAWING_WEEKS,
  WEEKS,
  challengeRules,
  formatMoney,
  formatPercent,
  nextWeighIn,
  participantTotalPercent,
  potBreakdown,
  qualifiesForDrawing,
  qualifiesForOverall,
  rankParticipants,
  weeklyPercents,
  type ParticipantRecord,
} from "./challenge";
import type { DrawingRecord } from "./store";

export type PublicWeekCell = {
  week: number;
  percent: number | null;
  display: string;
  qualified: boolean;
};

export type PublicLeaderboardRow = {
  rank: number;
  name: string;
  weeks: PublicWeekCell[];
  totalPercent: number | null;
  totalDisplay: string;
};

export type PublicDashboard = {
  challenge: {
    name: string;
    startLabel: string;
    endLabel: string;
    nextWeighInLabel: string;
    nextWeighInName: string;
    complete: boolean;
  };
  pot: {
    totalDisplay: string;
    paidParticipants: number;
    entryFeeDisplay: string;
    weeklyPrizeDisplay: string;
    weeklyPrizeCount: number;
    grandPrizeDisplay: string;
  };
  leaderboard: PublicLeaderboardRow[];
  drawings: Array<{
    week: number;
    label: string;
    dateLabel: string;
    prizeDisplay: string;
    winnerName: string | null;
    qualifiedNames: string[];
  }>;
  overall: {
    prizeDisplay: string;
    winnerNames: string[];
    ready: boolean;
  };
  rules: string[];
};

const FORBIDDEN_PUBLIC_KEYS = [
  "weight",
  "weights",
  "startingWeight",
  "startWeight",
  "weekWeight",
  "weighIns",
  "weigh_ins",
  "feePaid",
  "fee_paid",
  "onTime",
  "on_time",
];

export function buildPublicDashboard(input: {
  participants: ParticipantRecord[];
  drawings: DrawingRecord[];
  entryFeeCents: number;
  weighInRefs?: string;
  now?: Date;
}): PublicDashboard {
  const paidCount = input.participants.filter((person) => person.feePaid).length;
  const pot = potBreakdown(paidCount, input.entryFeeCents);
  const next = nextWeighIn(input.now);
  const drawingByWeek = new Map(input.drawings.map((drawing) => [drawing.week, drawing]));

  const leaderboard = rankParticipants(
    input.participants.map((person) => {
      const percents = weeklyPercents(person);
      const totalPercent = participantTotalPercent(person);
      return {
        name: person.name,
        totalPercent,
        weeks: percents.map((percent, index) => {
          const week = (index + 1) as 1 | 2 | 3 | 4 | 5 | 6;
          return {
            week,
            percent,
            display: formatPercent(percent),
            qualified: percent != null && percent > 1,
          };
        }),
        totalDisplay: formatPercent(totalPercent),
      };
    }),
  );

  const overallEligible = input.participants.filter(qualifiesForOverall);
  const best = overallEligible.reduce<number | null>((current, person) => {
    const total = participantTotalPercent(person);
    if (total == null) return current;
    if (current == null || total > current) return total;
    return current;
  }, null);
  const winnerNames =
    best == null
      ? []
      : overallEligible
          .filter((person) => participantTotalPercent(person) === best)
          .map((person) => person.name)
          .sort((a, b) => a.localeCompare(b));

  return {
    challenge: {
      name: "6-Week Weightloss Challenge",
      startLabel: "Tue, Jan 5, 2027",
      endLabel: "Tue, Feb 16, 2027",
      nextWeighInLabel: next.cutoffLabel,
      nextWeighInName: next.week ? next.week.label : "Complete",
      complete: next.complete,
    },
    pot: {
      totalDisplay: formatMoney(pot.totalCents),
      paidParticipants: paidCount,
      entryFeeDisplay: formatMoney(input.entryFeeCents),
      weeklyPrizeDisplay: formatMoney(pot.weeklyPrizeCents),
      weeklyPrizeCount: 4,
      grandPrizeDisplay: formatMoney(pot.grandPrizeCents),
    },
    leaderboard,
    drawings: DRAWING_WEEKS.map((week) => {
      const meta = WEEKS.find((item) => item.week === week)!;
      const recorded = drawingByWeek.get(week);
      return {
        week,
        label: meta.label,
        dateLabel: meta.displayDate,
        prizeDisplay: formatMoney(pot.weeklyPrizeCents),
        winnerName: recorded?.winnerName ?? null,
        qualifiedNames: input.participants
          .filter((person) => qualifiesForDrawing(person, week))
          .map((person) => person.name)
          .sort((a, b) => a.localeCompare(b)),
      };
    }),
    overall: {
      prizeDisplay: formatMoney(pot.grandPrizeCents),
      winnerNames,
      ready: winnerNames.length > 0,
    },
    rules: challengeRules(input.weighInRefs),
  };
}

export function findForbiddenPublicKeys(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findForbiddenPublicKeys(item, `${path}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
      const next = path ? `${path}.${key}` : key;
      const hit = FORBIDDEN_PUBLIC_KEYS.includes(key) ? [next] : [];
      return [...hit, ...findForbiddenPublicKeys(child, next)];
    });
  }
  return [];
}

export function leaderboardCsv(dashboard: PublicDashboard): string {
  const header = ["Rank", "Name", "Week 1 %", "Week 2 %", "Week 3 %", "Week 4 %", "Week 5 %", "Week 6 %", "Total % Lost"];
  const rows = dashboard.leaderboard.map((row) => [
    String(row.rank),
    row.name,
    ...row.weeks.map((week) => week.display),
    row.totalDisplay,
  ]);
  return toCsv([header, ...rows]);
}

export function toCsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const safe = /^[=+\-@]/.test(cell) ? `'${cell}` : cell;
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\n");
}
