import { privateJson, requireAdmin } from "@/lib/auth";
import { buildAdminParticipants } from "@/lib/admin-view";
import { buildPublicDashboard } from "@/lib/public";
import { getChallengeSettings, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, settings] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getChallengeSettings(viewer.stage),
  ]);
  return privateJson({
    entryFeeCents: settings.entryFeeCents,
    entryFeeDollars: settings.entryFeeCents / 100,
    weighInRefs: settings.weighInRefs,
    startDate: settings.startDate,
    cutoffTime: settings.cutoffTime,
    weekDateOverrides: settings.weekDateOverrides,
    participants: buildAdminParticipants(participants, settings),
    drawings,
    dashboard: buildPublicDashboard({
      participants,
      drawings,
      entryFeeCents: settings.entryFeeCents,
      weighInRefs: settings.weighInRefs,
      schedule: settings,
    }),
  });
}
