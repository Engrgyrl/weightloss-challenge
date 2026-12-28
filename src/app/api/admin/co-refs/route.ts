import { jsonError, normalizeEmail, OWNER_EMAIL, privateJson, requireAdmin } from "@/lib/auth";
import { addCoRef, listCoRefEmails, removeCoRef } from "@/lib/store";
import { cleanEmail } from "@/lib/validate";

export async function POST(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = cleanEmail(body?.email);
  if (!email) return jsonError(400, "Enter a valid email address.");
  if (email === OWNER_EMAIL) return jsonError(400, "The app owner already has admin access.");
  await addCoRef(viewer.stage, email, viewer.email || viewer.name);
  return privateJson({ coRefs: await listCoRefEmails(viewer.stage) }, 201);
}

export async function DELETE(request: Request) {
  const viewer = await requireAdmin(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = cleanEmail(body?.email) ?? (typeof body?.email === "string" ? normalizeEmail(body.email) : null);
  if (!email) return jsonError(400, "Enter a valid email address.");
  await removeCoRef(viewer.stage, email);
  return privateJson({ coRefs: await listCoRefEmails(viewer.stage) });
}
