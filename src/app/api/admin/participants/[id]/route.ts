import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { deleteParticipant, listParticipants, updateParticipant } from "@/lib/store";
import { cleanName } from "@/lib/validate";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { name?: unknown; feePaid?: unknown } | null;
  const patch: { name?: string; feePaid?: boolean } = {};
  if (body?.name !== undefined) {
    const name = cleanName(body.name);
    if (!name) return jsonError(400, "Enter a participant name.");
    const existing = await listParticipants(viewer.stage);
    if (existing.some((person) => person.id !== id && person.name.toLowerCase() === name.toLowerCase())) {
      return jsonError(409, "That participant is already on the list.");
    }
    patch.name = name;
  }
  if (body?.feePaid !== undefined) {
    if (typeof body.feePaid !== "boolean") return jsonError(400, "Fee paid must be true or false.");
    patch.feePaid = body.feePaid;
  }
  const updated = await updateParticipant(viewer.stage, id, patch);
  if (!updated) return jsonError(404, "Participant not found.");
  return privateJson({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const deleted = await deleteParticipant(viewer.stage, id);
  if (!deleted) return jsonError(404, "Participant not found.");
  return privateJson({ ok: true });
}
