import { sql, withTransaction, type QueryFn } from "./db";
import {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_START_DATE,
  DEFAULT_WEIGH_IN_REFS,
  parseWeight,
  type ChallengeSchedule,
  type ParticipantRecord,
  type WeekDateOverrides,
  type WeekNumber,
  type WeighInRecord,
} from "./challenge";
import { cleanCutoffTime, cleanIsoDate, cleanWeekDateOverrides } from "./validate";

export type AppStage = "production" | "preview";

type ParticipantRow = {
  id: string;
  name: string;
  fee_paid: boolean;
};

type WeighInRow = {
  participant_id: string;
  week: number;
  weight: string | number;
  on_time: boolean;
};

type DrawingRow = {
  week: number;
  winner_participant_id: string | null;
  winner_name: string;
  drawn_at: string | Date;
};

type SettingsRow = {
  entry_fee_cents: number;
  weigh_in_refs: string;
  start_date: string | Date;
  cutoff_time: string;
  week_date_overrides: string;
};

export type ChallengeSettings = ChallengeSchedule & {
  entryFeeCents: number;
  weighInRefs: string;
};

export type DrawingRecord = {
  week: 1 | 2 | 3 | 4;
  winnerParticipantId: string | null;
  winnerName: string;
  drawnAt: string;
};

export async function getEntryFeeCents(stage: AppStage): Promise<number> {
  const rows = await sql<SettingsRow>(
    "select entry_fee_cents from settings where stage = $1",
    [stage],
  );
  return rows[0]?.entry_fee_cents ?? 2000;
}

export async function setEntryFeeCents(stage: AppStage, cents: number): Promise<void> {
  await sql(
    `insert into settings (stage, entry_fee_cents) values ($1, $2)
     on conflict (stage) do update set entry_fee_cents = excluded.entry_fee_cents`,
    [stage, cents],
  );
}

export async function getWeighInRefs(stage: AppStage): Promise<string> {
  const rows = await sql<SettingsRow>(
    "select weigh_in_refs from settings where stage = $1",
    [stage],
  );
  const refs = rows[0]?.weigh_in_refs?.trim() ?? "";
  return refs || DEFAULT_WEIGH_IN_REFS;
}

export async function setWeighInRefs(stage: AppStage, refs: string): Promise<void> {
  await sql(
    `insert into settings (stage, entry_fee_cents, weigh_in_refs) values ($1, 2000, $2)
     on conflict (stage) do update set weigh_in_refs = excluded.weigh_in_refs`,
    [stage, refs],
  );
}

function isoDate(value: string | Date): string {
  if (typeof value === "string") return value.slice(0, 10);
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseOverrides(raw: string | null | undefined): WeekDateOverrides {
  if (!raw) return {};
  try {
    return cleanWeekDateOverrides(JSON.parse(raw)) ?? {};
  } catch {
    return {};
  }
}

export async function getChallengeSettings(stage: AppStage): Promise<ChallengeSettings> {
  const rows = await sql<SettingsRow>(
    `select entry_fee_cents, weigh_in_refs, start_date, cutoff_time, week_date_overrides
     from settings where stage = $1`,
    [stage],
  );
  const row = rows[0];
  return {
    entryFeeCents: row?.entry_fee_cents ?? 2000,
    weighInRefs: row?.weigh_in_refs?.trim() || DEFAULT_WEIGH_IN_REFS,
    startDate: row?.start_date ? isoDate(row.start_date) : DEFAULT_START_DATE,
    cutoffTime: cleanCutoffTime(row?.cutoff_time) ?? DEFAULT_CUTOFF_TIME,
    weekDateOverrides: parseOverrides(row?.week_date_overrides),
  };
}

export async function setChallengeSchedule(
  stage: AppStage,
  patch: { startDate?: string; cutoffTime?: string; weekDateOverrides?: WeekDateOverrides },
): Promise<void> {
  const current = await getChallengeSettings(stage);
  const startDate = patch.startDate ?? current.startDate;
  const cutoffTime = patch.cutoffTime ?? current.cutoffTime;
  const weekDateOverrides = patch.weekDateOverrides ?? current.weekDateOverrides;
  if (!cleanIsoDate(startDate) || !cleanCutoffTime(cutoffTime)) {
    throw new Error("Challenge schedule is invalid.");
  }
  await sql(
    `insert into settings (stage, entry_fee_cents, start_date, cutoff_time, week_date_overrides)
     values ($1, 2000, $2, $3, $4)
     on conflict (stage) do update set
       start_date = excluded.start_date,
       cutoff_time = excluded.cutoff_time,
       week_date_overrides = excluded.week_date_overrides`,
    [stage, startDate, cutoffTime, JSON.stringify(weekDateOverrides)],
  );
}

export async function listParticipants(stage: AppStage): Promise<ParticipantRecord[]> {
  const people = await sql<ParticipantRow>(
    "select id, name, fee_paid from participants where stage = $1 order by name, created_at",
    [stage],
  );
  if (people.length === 0) return [];
  const weighIns = await sql<WeighInRow>(
    `select w.participant_id, w.week, w.weight, w.on_time
     from weigh_ins w
     join participants p on p.id = w.participant_id
     where p.stage = $1
     order by w.week`,
    [stage],
  );
  const byPerson = new Map<string, WeighInRecord[]>();
  for (const row of weighIns) {
    const list = byPerson.get(row.participant_id) ?? [];
    const weight = parseWeight(row.weight);
    if (weight == null) continue;
    list.push({
      week: row.week as WeekNumber,
      weight,
      onTime: row.on_time,
    });
    byPerson.set(row.participant_id, list);
  }
  return people.map((person) => ({
    id: person.id,
    name: person.name,
    feePaid: person.fee_paid,
    weighIns: byPerson.get(person.id) ?? [],
  }));
}

export async function addParticipant(stage: AppStage, name: string): Promise<ParticipantRecord> {
  const rows = await sql<ParticipantRow>(
    `insert into participants (stage, name) values ($1, $2)
     returning id, name, fee_paid`,
    [stage, name],
  );
  const row = rows[0];
  return { id: row.id, name: row.name, feePaid: row.fee_paid, weighIns: [] };
}

export async function updateParticipant(
  stage: AppStage,
  id: string,
  patch: { name?: string; feePaid?: boolean },
): Promise<boolean> {
  const current = await sql<ParticipantRow>(
    "select id, name, fee_paid from participants where stage = $1 and id = $2",
    [stage, id],
  );
  if (!current[0]) return false;
  const name = patch.name ?? current[0].name;
  const feePaid = patch.feePaid ?? current[0].fee_paid;
  await sql(
    "update participants set name = $3, fee_paid = $4, updated_at = now() where stage = $1 and id = $2",
    [stage, id, name, feePaid],
  );
  return true;
}

export async function deleteParticipant(stage: AppStage, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "delete from participants where stage = $1 and id = $2 returning id",
    [stage, id],
  );
  return rows.length > 0;
}

export async function upsertWeighIn(
  stage: AppStage,
  participantId: string,
  week: WeekNumber,
  weight: number | null,
  onTime: boolean,
): Promise<boolean> {
  const owner = await sql<{ id: string }>(
    "select id from participants where stage = $1 and id = $2",
    [stage, participantId],
  );
  if (!owner[0]) return false;
  if (weight == null) {
    await sql("delete from weigh_ins where participant_id = $1 and week = $2", [participantId, week]);
    return true;
  }
  await sql(
    `insert into weigh_ins (participant_id, week, weight, on_time, recorded_at)
     values ($1, $2, $3, $4, now())
     on conflict (participant_id, week)
     do update set weight = excluded.weight, on_time = excluded.on_time, recorded_at = now()`,
    [participantId, week, weight, onTime],
  );
  return true;
}

export async function setOnTime(
  stage: AppStage,
  participantId: string,
  week: WeekNumber,
  onTime: boolean,
): Promise<boolean> {
  const owner = await sql<{ id: string }>(
    "select id from participants where stage = $1 and id = $2",
    [stage, participantId],
  );
  if (!owner[0]) return false;
  const rows = await sql<{ participant_id: string }>(
    `update weigh_ins set on_time = $3
     where participant_id = $1 and week = $2
     returning participant_id`,
    [participantId, week, onTime],
  );
  return rows.length > 0;
}

export async function listDrawings(stage: AppStage): Promise<DrawingRecord[]> {
  const rows = await sql<DrawingRow>(
    "select week, winner_participant_id, winner_name, drawn_at from drawings where stage = $1 order by week",
    [stage],
  );
  return rows.map((row) => ({
    week: row.week as 1 | 2 | 3 | 4,
    winnerParticipantId: row.winner_participant_id,
    winnerName: row.winner_name,
    drawnAt: new Date(row.drawn_at).toISOString(),
  }));
}

export async function recordDrawing(
  stage: AppStage,
  week: 1 | 2 | 3 | 4,
  winnerParticipantId: string,
  winnerName: string,
): Promise<void> {
  await sql(
    `insert into drawings (stage, week, winner_participant_id, winner_name, drawn_at)
     values ($1, $2, $3, $4, now())
     on conflict (stage, week)
     do update set winner_participant_id = excluded.winner_participant_id,
                   winner_name = excluded.winner_name,
                   drawn_at = now()`,
    [stage, week, winnerParticipantId, winnerName],
  );
}

export async function clearDrawing(stage: AppStage, week: 1 | 2 | 3 | 4): Promise<void> {
  await sql("delete from drawings where stage = $1 and week = $2", [stage, week]);
}

export type BackupPayload = {
  version: 1;
  exportedAt: string;
  entryFeeCents: number;
  weighInRefs: string;
  startDate: string;
  cutoffTime: string;
  weekDateOverrides: WeekDateOverrides;
  participants: ParticipantRecord[];
  drawings: DrawingRecord[];
};

export async function exportBackup(stage: AppStage): Promise<BackupPayload> {
  const [participants, drawings, settings] = await Promise.all([
    listParticipants(stage),
    listDrawings(stage),
    getChallengeSettings(stage),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entryFeeCents: settings.entryFeeCents,
    weighInRefs: settings.weighInRefs,
    startDate: settings.startDate,
    cutoffTime: settings.cutoffTime,
    weekDateOverrides: settings.weekDateOverrides,
    participants,
    drawings,
  };
}

export async function importBackup(stage: AppStage, payload: BackupPayload): Promise<void> {
  await withTransaction(async (query: QueryFn) => {
    await query("delete from drawings where stage = $1", [stage]);
    await query(
      `delete from weigh_ins
       where participant_id in (select id from participants where stage = $1)`,
      [stage],
    );
    await query("delete from participants where stage = $1", [stage]);
    await query(
      `insert into settings (stage, entry_fee_cents, weigh_in_refs, start_date, cutoff_time, week_date_overrides)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (stage) do update set entry_fee_cents = excluded.entry_fee_cents,
                                         weigh_in_refs = excluded.weigh_in_refs,
                                         start_date = excluded.start_date,
                                         cutoff_time = excluded.cutoff_time,
                                         week_date_overrides = excluded.week_date_overrides`,
      [
        stage,
        payload.entryFeeCents,
        payload.weighInRefs,
        payload.startDate,
        payload.cutoffTime,
        JSON.stringify(payload.weekDateOverrides),
      ],
    );
    for (const person of payload.participants) {
      await query(
        `insert into participants (id, stage, name, fee_paid) values ($1, $2, $3, $4)`,
        [person.id, stage, person.name, person.feePaid],
      );
      for (const weighIn of person.weighIns) {
        await query(
          `insert into weigh_ins (participant_id, week, weight, on_time) values ($1, $2, $3, $4)`,
          [person.id, weighIn.week, weighIn.weight, weighIn.onTime],
        );
      }
    }
    for (const drawing of payload.drawings) {
      await query(
        `insert into drawings (stage, week, winner_participant_id, winner_name, drawn_at)
         values ($1, $2, $3, $4, $5)`,
        [stage, drawing.week, drawing.winnerParticipantId, drawing.winnerName, drawing.drawnAt],
      );
    }
  });
}
