import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { buildWeeks, cutoffPassed } from "@/lib/challenge";
import { getChallengeSettings, setOnTime, upsertWeighIn } from "@/lib/store";
import { cleanWeek, cleanWeight } from "@/lib/validate";

export async function PUT(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as {
    participantId?: unknown;
    week?: unknown;
    weight?: unknown;
    onTime?: unknown;
  } | null;
  if (typeof body?.participantId !== "string" || body.participantId.length < 8) {
    return jsonError(400, "Participant is required.");
  }
  const week = cleanWeek(body.week);
  if (week == null) return jsonError(400, "Week must be 0 through 6.");
  if (body.onTime !== undefined && typeof body.onTime !== "boolean") {
    return jsonError(400, "On-time must be true or false.");
  }

  if (body.weight === undefined && typeof body.onTime === "boolean") {
    const updated = await setOnTime(viewer.stage, body.participantId, week, body.onTime);
    if (!updated) return jsonError(400, "Enter a weight before marking on-time status.");
    return privateJson({ ok: true });
  }

  const weight = cleanWeight(body.weight);
  if (weight === undefined) return jsonError(400, "Enter a weight between 50 and 800.");
  const settings = await getChallengeSettings(viewer.stage);
  const weekDate = buildWeeks(settings).find((item) => item.week === week)?.date;
  const onTime =
    typeof body.onTime === "boolean"
      ? body.onTime
      : weekDate
        ? !cutoffPassed(weekDate, new Date(), settings.cutoffTime)
        : true;
  const saved = await upsertWeighIn(viewer.stage, body.participantId, week, weight, onTime);
  if (!saved) return jsonError(404, "Participant not found.");
  return privateJson({ ok: true });
}
