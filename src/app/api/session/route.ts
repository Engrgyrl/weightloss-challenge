import { jsonError, privateJson, rejectCrossSite } from "@/lib/auth";
import { codesReady } from "@/lib/passwords";
import { createSessionToken, readSession, revokeSession, sessionCookie } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const ready = await codesReady();
    const session = ready ? await readSession(request) : null;
    return privateJson({
      ready,
      unlocked: session != null,
      isAdmin: session?.role === "admin",
    });
  } catch (error) {
    console.error(error);
    return privateJson({ error: "There was a server error. The password was not checked." }, 503);
  }
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  try {
    if (!(await codesReady())) {
      return jsonError(503, "This challenge is locked until its access codes are configured.");
    }
    const session = await readSession(request);
    if (!session) return jsonError(401, "Enter the password.");
    const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
    if (body?.role !== "viewer") return jsonError(400, "Choose the participant view.");
    await revokeSession(session);
    const created = await createSessionToken("viewer");
    const response = privateJson({ ok: true, isAdmin: false });
    response.headers.append("set-cookie", sessionCookie(created.token, request, created.maxAge));
    return response;
  } catch (error) {
    console.error(error);
    return jsonError(503, "There was a server error. The password was not checked.");
  }
}
