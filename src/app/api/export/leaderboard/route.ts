import { requireAdmin } from "@/lib/auth";
import { buildPublicDashboard, findForbiddenPublicKeys, leaderboardCsv } from "@/lib/public";
import { getChallengeSettings, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, settings] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getChallengeSettings(viewer.stage),
  ]);
  const dashboard = buildPublicDashboard({
    participants,
    drawings,
    entryFeeCents: settings.entryFeeCents,
    weighInRefs: settings.weighInRefs,
    schedule: settings,
  });
  if (findForbiddenPublicKeys(dashboard).length > 0) {
    return new Response("Export unavailable.", { status: 500 });
  }
  return new Response(leaderboardCsv(dashboard), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="leaderboard-percent.csv"',
      "cache-control": "private, no-store",
    },
  });
}
