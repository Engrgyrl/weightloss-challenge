import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { setEntryFeeCents } from "@/lib/store";
import { cleanFeeDollars } from "@/lib/validate";

export async function PATCH(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { entryFeeDollars?: unknown } | null;
  const cents = cleanFeeDollars(body?.entryFeeDollars);
  if (cents == null) return jsonError(400, "Enter an entry fee between $1 and $500.");
  await setEntryFeeCents(viewer.stage, cents);
  return privateJson({ ok: true, entryFeeCents: cents });
}
