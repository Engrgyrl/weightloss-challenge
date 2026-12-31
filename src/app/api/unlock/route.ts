import { jsonError, privateJson, rejectCrossSite } from "@/lib/auth";
import { codesReady, matchesAdminCode, matchesViewerCode, normalizeAccessCode } from "@/lib/passwords";
import { clearUnlockFailures, recordUnlockFailure, tooManyUnlockAttempts } from "@/lib/rate-limit";
import { clearSessionCookie, createSessionToken, readSession, revokeSession, sessionCookie } from "@/lib/session";

const WRONG_PASSWORD = "That password didn't work. Please try again.";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  try {
    if (!(await codesReady())) {
      return jsonError(503, "This challenge is locked until its access codes are configured.");
    }
  } catch (error) {
    console.error(error);
    return jsonError(503, "There was a server error. The password was not checked.");
  }
  if (tooManyUnlockAttempts(request)) {
    return jsonError(429, "Too many tries. Wait a few minutes and try again.");
  }
  const body = (await request.json().catch(() => null)) as { code?: unknown; role?: unknown } | null;
  const code = typeof body?.code === "string" ? normalizeAccessCode(body.code) : "";
  const adminOnly = body?.role === "admin";
  if (code.length < 1) return jsonError(400, "Enter the password.");
  if (code.length > 200) return jsonError(400, "That password didn't work. Please try again.");

  try {
    const adminMatch = await matchesAdminCode(code);
    const viewerMatch = adminOnly ? false : await matchesViewerCode(code);
    if (adminOnly && !adminMatch) {
      recordUnlockFailure(request);
      return jsonError(401, WRONG_PASSWORD);
    }
    if (!adminOnly && !adminMatch && !viewerMatch) {
      recordUnlockFailure(request);
      return jsonError(401, WRONG_PASSWORD);
    }

    const sessionRole = adminMatch ? "admin" : "viewer";
    const created = await createSessionToken(sessionRole);
    const response = privateJson({ ok: true, isAdmin: sessionRole === "admin" });
    response.headers.append("set-cookie", sessionCookie(created.token, request, created.maxAge));
    clearUnlockFailures(request);
    return response;
  } catch (error) {
    console.error(error);
    return jsonError(503, "There was a server error. The password was not checked.");
  }
}

export async function DELETE(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  try {
    const session = await readSession(request);
    if (session) await revokeSession(session);
  } catch (error) {
    console.error(error);
    return jsonError(503, "Could not log out. Please try again.");
  }
  const response = privateJson({ ok: true });
  response.headers.append("set-cookie", clearSessionCookie(request));
  return response;
}
