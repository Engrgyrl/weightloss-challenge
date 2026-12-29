import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { setEntryFeeCents, setWeighInRefs } from "@/lib/store";
import { cleanFeeDollars, cleanWeighInRefs } from "@/lib/validate";

export async function PATCH(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as {
    entryFeeDollars?: unknown;
    weighInRefs?: unknown;
  } | null;
  if (!body || (body.entryFeeDollars === undefined && body.weighInRefs === undefined)) {
    return jsonError(400, "Update the entry fee or the weigh-in refs.");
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

  return privateJson({ ok: true, entryFeeCents, weighInRefs });
}
