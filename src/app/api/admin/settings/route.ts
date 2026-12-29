import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { setChallengeSchedule, setEntryFeeCents, setWeighInRefs } from "@/lib/store";
import {
  cleanCutoffTime,
  cleanFeeDollars,
  cleanIsoDate,
  cleanWeekDateOverrides,
  cleanWeighInRefs,
} from "@/lib/validate";

export async function PATCH(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as {
    entryFeeDollars?: unknown;
    weighInRefs?: unknown;
    startDate?: unknown;
    cutoffTime?: unknown;
    weekDateOverrides?: unknown;
  } | null;
  if (
    !body ||
    (body.entryFeeDollars === undefined &&
      body.weighInRefs === undefined &&
      body.startDate === undefined &&
      body.cutoffTime === undefined &&
      body.weekDateOverrides === undefined)
  ) {
    return jsonError(400, "Update a challenge setting.");
  }

  let entryFeeCents: number | undefined;
  if (body.entryFeeDollars !== undefined) {
    const cents = cleanFeeDollars(body.entryFeeDollars);
    if (cents == null) return jsonError(400, "Enter an entry fee between $1 and $500.");
    await setEntryFeeCents(viewer.stage, cents);
    entryFeeCents = cents;
  }

  let weighInRefs: string | undefined;
  if (body.weighInRefs !== undefined) {
    const refs = cleanWeighInRefs(body.weighInRefs);
    if (!refs) return jsonError(400, "Enter the weigh-in refs.");
    await setWeighInRefs(viewer.stage, refs);
    weighInRefs = refs;
  }

  const schedulePatch: { startDate?: string; cutoffTime?: string; weekDateOverrides?: Record<string, string> } = {};
  if (body.startDate !== undefined) {
    const startDate = cleanIsoDate(body.startDate);
    if (!startDate) return jsonError(400, "Enter a valid challenge start date.");
    schedulePatch.startDate = startDate;
  }
  if (body.cutoffTime !== undefined) {
    const cutoffTime = cleanCutoffTime(body.cutoffTime);
    if (!cutoffTime) return jsonError(400, "Enter a cutoff time as HH:MM.");
    schedulePatch.cutoffTime = cutoffTime;
  }
  if (body.weekDateOverrides !== undefined) {
    const overrides = cleanWeekDateOverrides(body.weekDateOverrides);
    if (!overrides) return jsonError(400, "Week date overrides must use valid dates.");
    schedulePatch.weekDateOverrides = overrides;
  }
  if (Object.keys(schedulePatch).length > 0) {
    await setChallengeSchedule(viewer.stage, schedulePatch);
  }

  return privateJson({ ok: true, entryFeeCents, weighInRefs, ...schedulePatch });
}
