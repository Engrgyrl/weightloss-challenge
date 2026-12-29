import { privateJson, requireViewer } from "@/lib/auth";
import { buildPublicDashboard, findForbiddenPublicKeys } from "@/lib/public";
import { getEntryFeeCents, getWeighInRefs, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, entryFeeCents, weighInRefs] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getEntryFeeCents(viewer.stage),
    getWeighInRefs(viewer.stage),
  ]);
  const dashboard = buildPublicDashboard({ participants, drawings, entryFeeCents, weighInRefs });
  const leaked = findForbiddenPublicKeys(dashboard);
  if (leaked.length > 0) {
    return privateJson({ error: "Dashboard unavailable." }, 500);
  }
  return privateJson({
    viewer: { name: viewer.name, isAdmin: viewer.isAdmin },
    ...dashboard,
  });
}
