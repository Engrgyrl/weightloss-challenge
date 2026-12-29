import {
  buildWeeks,
  defaultSchedule,
  formatPercent,
  participantTotalPercent,
  qualifiesForDrawing,
  weeklyPercents,
  weightForWeek,
  onTimeForWeek,
  type ChallengeSchedule,
  type ParticipantRecord,
  type WeekNumber,
} from "./challenge";
import type { DrawingRecord } from "./store";
import { toCsv } from "./public";

export type AdminParticipant = {
  id: string;
  name: string;
  feePaid: boolean;
  weeks: Array<{
    week: WeekNumber;
    weight: number | null;
    onTime: boolean;
    weeklyPercent: number | null;
    weeklyDisplay: string;
  }>;
  totalPercent: number | null;
  totalDisplay: string;
};

export function buildAdminParticipants(
  participants: ParticipantRecord[],
  schedule: ChallengeSchedule = defaultSchedule(),
): AdminParticipant[] {
  const weeks = buildWeeks(schedule);
  return participants.map((person) => {
    const percents = weeklyPercents(person);
    const totalPercent = participantTotalPercent(person);
    return {
      id: person.id,
      name: person.name,
      feePaid: person.feePaid,
      weeks: weeks.map((meta) => {
        const weeklyPercent = meta.week === 0 ? null : percents[meta.week - 1];
        return {
          week: meta.week,
          weight: weightForWeek(person, meta.week),
          onTime: onTimeForWeek(person, meta.week),
          weeklyPercent,
          weeklyDisplay: meta.week === 0 ? "—" : formatPercent(weeklyPercent),
        };
      }),
      totalPercent,
      totalDisplay: formatPercent(totalPercent),
    };
  });
}

export function eligibleForWeek(participants: ParticipantRecord[], week: 1 | 2 | 3 | 4) {
  return participants
    .filter((person) => qualifiesForDrawing(person, week))
    .map((person) => ({ id: person.id, name: person.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function adminBackupCsv(input: {
  participants: ParticipantRecord[];
  drawings: DrawingRecord[];
  entryFeeCents: number;
  schedule?: ChallengeSchedule;
}): string {
  const weeks = buildWeeks(input.schedule ?? defaultSchedule());
  const header = [
    "Name",
    "Fee Paid",
    ...weeks.flatMap((week) => [
      `${week.week === 0 ? "Start" : week.label} Weight (${week.displayDate})`,
      `${week.week === 0 ? "Start" : week.label} On Time`,
    ]),
    "Total % Lost",
  ];
  const rows = input.participants.map((person) => {
    const cells = [person.name, person.feePaid ? "yes" : "no"];
    for (const week of [0, 1, 2, 3, 4, 5, 6] as WeekNumber[]) {
      const weight = weightForWeek(person, week);
      cells.push(weight == null ? "" : weight.toFixed(2));
      cells.push(weight == null ? "" : onTimeForWeek(person, week) ? "yes" : "no");
    }
    cells.push(formatPercent(participantTotalPercent(person)));
    return cells;
  });
  const drawingRows = [
    [],
    ["Drawings"],
    ["Week", "Winner"],
    ...input.drawings.map((drawing) => [String(drawing.week), drawing.winnerName]),
    [],
    ["Entry fee cents", String(input.entryFeeCents)],
  ];
  return toCsv([header, ...rows, ...drawingRows]);
}
