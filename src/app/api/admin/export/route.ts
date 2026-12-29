import { requireAdmin } from "@/lib/auth";
import { adminBackupCsv } from "@/lib/admin-view";
import { getChallengeSettings, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, settings] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getChallengeSettings(viewer.stage),
  ]);
  return new Response(
    adminBackupCsv({
      participants,
      drawings,
      entryFeeCents: settings.entryFeeCents,
      schedule: settings,
    }),
    {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="challenge-admin-backup.csv"',
        "cache-control": "private, no-store",
      },
    },
  );
}
