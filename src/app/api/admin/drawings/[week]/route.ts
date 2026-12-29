import { randomInt } from "node:crypto";
import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { eligibleForWeek } from "@/lib/admin-view";
import { clearDrawing, listParticipants, recordDrawing } from "@/lib/store";
import { cleanDrawingWeek } from "@/lib/validate";

export async function GET(request: Request, context: { params: Promise<{ week: string }> }) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const week = cleanDrawingWeek((await context.params).week);
  if (!week) return jsonError(400, "Choose a drawing week from 1 to 4.");
  const eligible = eligibleForWeek(await listParticipants(viewer.stage), week);
  return privateJson({ week, eligible });
}

export async function POST(request: Request, context: { params: Promise<{ week: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const week = cleanDrawingWeek((await context.params).week);
  if (!week) return jsonError(400, "Choose a drawing week from 1 to 4.");
  const body = (await request.json().catch(() => null)) as { action?: unknown; winnerId?: unknown } | null;
  const action = body?.action;
  const participants = await listParticipants(viewer.stage);
  const eligible = eligibleForWeek(participants, week);

  if (action === "draw") {
    if (eligible.length === 0) return jsonError(400, "No paid, on-time participants lost more than 1% this week.");
    const winner = eligible[randomInt(eligible.length)];
    return privateJson({ week, eligible, winner });
  }

  if (action === "record") {
    if (typeof body?.winnerId !== "string") return jsonError(400, "Winner is required.");
    const winner = eligible.find((person) => person.id === body.winnerId);
    if (!winner) return jsonError(400, "That participant is not eligible for this drawing.");
    await recordDrawing(viewer.stage, week, winner.id, winner.name);
    return privateJson({ ok: true, winner });
  }

  return jsonError(400, "Unknown drawing action.");
}

export async function DELETE(request: Request, context: { params: Promise<{ week: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const week = cleanDrawingWeek((await context.params).week);
  if (!week) return jsonError(400, "Choose a drawing week from 1 to 4.");
  await clearDrawing(viewer.stage, week);
  return privateJson({ ok: true });
}
