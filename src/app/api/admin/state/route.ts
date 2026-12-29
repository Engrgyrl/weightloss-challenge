import { privateJson, requireAdmin } from "@/lib/auth";
import { buildAdminParticipants } from "@/lib/admin-view";
import { buildPublicDashboard } from "@/lib/public";
import { getEntryFeeCents, getWeighInRefs, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, entryFeeCents, weighInRefs] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getEntryFeeCents(viewer.stage),
    getWeighInRefs(viewer.stage),
  ]);
  return privateJson({
    entryFeeCents,
    entryFeeDollars: entryFeeCents / 100,
    weighInRefs,
    participants: buildAdminParticipants(participants),
    drawings,
    dashboard: buildPublicDashboard({ participants, drawings, entryFeeCents, weighInRefs }),
  });
}
