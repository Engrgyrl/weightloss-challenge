import { DEFAULT_CUTOFF_TIME, DEFAULT_START_DATE, DEFAULT_WEIGH_IN_REFS } from "./challenge";
import {
  cleanCutoffTime,
  cleanDrawingWeek,
  cleanIsoDate,
  cleanName,
  cleanWeek,
  cleanWeekDateOverrides,
  cleanWeight,
  cleanWeighInRefs,
} from "./validate";
import type { BackupPayload } from "./store";
import type { ParticipantRecord, WeekNumber, WeighInRecord } from "./challenge";
import type { DrawingRecord } from "./store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseBackup(value: unknown): BackupPayload | string {
  if (!value || typeof value !== "object") return "That backup file is not a challenge backup.";
  const payload = value as Record<string, unknown>;
  if (payload.version !== 1 || !Array.isArray(payload.participants) || !Array.isArray(payload.drawings)) {
    return "That backup file is not a challenge backup.";
  }
  const fee = Number(payload.entryFeeCents);
  if (!Number.isInteger(fee) || fee < 100 || fee > 50000) return "Backup entry fee is invalid.";
  const weighInRefs =
    payload.weighInRefs == null ? DEFAULT_WEIGH_IN_REFS : cleanWeighInRefs(payload.weighInRefs);
  if (!weighInRefs) return "Backup weigh-in refs are invalid.";
  const startDate = payload.startDate == null ? DEFAULT_START_DATE : cleanIsoDate(payload.startDate);
  if (!startDate) return "Backup start date is invalid.";
  const cutoffTime = payload.cutoffTime == null ? DEFAULT_CUTOFF_TIME : cleanCutoffTime(payload.cutoffTime);
  if (!cutoffTime) return "Backup cutoff time is invalid.";
  const weekDateOverrides = cleanWeekDateOverrides(payload.weekDateOverrides);
  if (!weekDateOverrides) return "Backup week dates are invalid.";
  if (payload.participants.length > 200) return "Backup has too many participants.";
  if (payload.drawings.length > 4) return "Backup drawings are invalid.";

  const participants: ParticipantRecord[] = [];
  const names = new Set<string>();
  const ids = new Set<string>();
  for (const raw of payload.participants) {
    if (!raw || typeof raw !== "object") return "Backup participant is invalid.";
    const person = raw as Record<string, unknown>;
    const name = cleanName(person.name);
    if (!name || typeof person.id !== "string" || !UUID.test(person.id)) return "Backup participant is invalid.";
    if (typeof person.feePaid !== "boolean") return "Backup participant is invalid.";
    const key = name.toLowerCase();
    if (names.has(key) || ids.has(person.id)) return "Backup participant is invalid.";
    names.add(key);
    ids.add(person.id);
    const weighIns: WeighInRecord[] = [];
    const weeks = new Set<number>();
    if (person.weighIns != null && !Array.isArray(person.weighIns)) return "Backup weigh-in is invalid.";
    for (const item of (person.weighIns as unknown[]) ?? []) {
      if (!item || typeof item !== "object") return "Backup weigh-in is invalid.";
      const weighIn = item as Record<string, unknown>;
      const week = cleanWeek(weighIn.week);
      const weight = cleanWeight(weighIn.weight);
      if (week == null || weight == null || weight === undefined || typeof weighIn.onTime !== "boolean") {
        return "Backup weigh-in is invalid.";
      }
      if (weeks.has(week)) return "Backup weigh-in is invalid.";
      weeks.add(week);
      weighIns.push({ week: week as WeekNumber, weight, onTime: weighIn.onTime });
    }
    participants.push({ id: person.id, name, feePaid: person.feePaid, weighIns });
  }

  const drawings: DrawingRecord[] = [];
  const drawingWeeks = new Set<number>();
  for (const raw of payload.drawings) {
    if (!raw || typeof raw !== "object") return "Backup drawing is invalid.";
    const drawing = raw as Record<string, unknown>;
    const week = cleanDrawingWeek(drawing.week);
    const winnerName = cleanName(drawing.winnerName);
    if (!week || !winnerName || drawingWeeks.has(week)) return "Backup drawing is invalid.";
    drawingWeeks.add(week);
    const winnerId =
      typeof drawing.winnerParticipantId === "string" && UUID.test(drawing.winnerParticipantId)
        ? drawing.winnerParticipantId
        : null;
    const drawnAt =
      typeof drawing.drawnAt === "string" && !Number.isNaN(Date.parse(drawing.drawnAt))
        ? new Date(drawing.drawnAt).toISOString()
        : new Date().toISOString();
    drawings.push({ week, winnerParticipantId: winnerId, winnerName, drawnAt });
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entryFeeCents: fee,
    weighInRefs,
    startDate,
    cutoffTime,
    weekDateOverrides,
    participants,
    drawings,
  };
}
