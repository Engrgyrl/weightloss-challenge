import { jsonError, privateJson, rejectCrossSite, requireAdmin } from "@/lib/auth";
import { parseBackup } from "@/lib/backup";
import { exportBackup, importBackup } from "@/lib/store";

export async function GET(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const backup = await exportBackup(viewer.stage);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="challenge-backup.json"',
      "cache-control": "private, no-store",
    },
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const text = await request.text();
  if (text.length > 1_000_000) return jsonError(413, "Backup file is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return jsonError(400, "That backup file is not a challenge backup.");
  }
  const backup = parseBackup(parsed);
  if (typeof backup === "string") return jsonError(400, backup);
  await importBackup(viewer.stage, backup);
  return privateJson({ ok: true });
}
