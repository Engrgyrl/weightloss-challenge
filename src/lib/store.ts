import { sql } from "./db";
import {
  parseWeight,
  type ParticipantRecord,
  type WeekNumber,
  type WeighInRecord,
} from "./challenge";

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

export async function listCoRefEmails(stage: AppStage): Promise<string[]> {
  const rows = await sql<{ email: string }>(
    "select email from co_refs where stage = $1 order by email",
    [stage],
  );
  return rows.map((row) => row.email);
}

export async function addCoRef(stage: AppStage, email: string, addedBy: string): Promise<void> {
  await sql(
    `insert into co_refs (stage, email, added_by) values ($1, $2, $3)
     on conflict (stage, email) do nothing`,
    [stage, email, addedBy],
  );
}

export async function removeCoRef(stage: AppStage, email: string): Promise<void> {
  await sql("delete from co_refs where stage = $1 and email = $2", [stage, email]);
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
