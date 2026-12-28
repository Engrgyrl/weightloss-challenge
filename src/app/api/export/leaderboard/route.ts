import { requireViewer } from "@/lib/auth";
import { buildPublicDashboard, findForbiddenPublicKeys, leaderboardCsv } from "@/lib/public";
import { getEntryFeeCents, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, entryFeeCents] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getEntryFeeCents(viewer.stage),
  ]);
  const dashboard = buildPublicDashboard({ participants, drawings, entryFeeCents });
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
