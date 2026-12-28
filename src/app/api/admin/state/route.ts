import { privateJson, requireAdmin } from "@/lib/auth";
import { buildAdminParticipants } from "@/lib/admin-view";
import { buildPublicDashboard } from "@/lib/public";
import {
  getEntryFeeCents,
  listCoRefEmails,
  listDrawings,
  listParticipants,
} from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, entryFeeCents, coRefs] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getEntryFeeCents(viewer.stage),
    listCoRefEmails(viewer.stage),
  ]);
  return privateJson({
    entryFeeCents,
    entryFeeDollars: entryFeeCents / 100,
    coRefs,
    participants: buildAdminParticipants(participants),
    drawings,
    dashboard: buildPublicDashboard({ participants, drawings, entryFeeCents }),
  });
}
