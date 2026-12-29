import { requireAdmin } from "@/lib/auth";
import { adminBackupCsv } from "@/lib/admin-view";
import { getEntryFeeCents, listDrawings, listParticipants } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const [participants, drawings, entryFeeCents] = await Promise.all([
    listParticipants(viewer.stage),
    listDrawings(viewer.stage),
    getEntryFeeCents(viewer.stage),
  ]);
  return new Response(adminBackupCsv({ participants, drawings, entryFeeCents }), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="challenge-admin-backup.csv"',
      "cache-control": "private, no-store",
    },
  });
}
