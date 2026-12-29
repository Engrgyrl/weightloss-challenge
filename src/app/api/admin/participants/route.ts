import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { addParticipant, listParticipants } from "@/lib/store";
import { cleanName } from "@/lib/validate";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
  const name = cleanName(body?.name);
  if (!name) return jsonError(400, "Enter a participant name.");
  const existing = await listParticipants(viewer.stage);
  if (existing.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
    return jsonError(409, "That participant is already on the list.");
  }
  const participant = await addParticipant(viewer.stage, name);
  return privateJson({ participant }, 201);
}
