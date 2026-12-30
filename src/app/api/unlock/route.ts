import { jsonError, privateJson, rejectCrossSite } from "@/lib/auth";
import { codesReady, matchesAdminCode, matchesViewerCode } from "@/lib/passwords";
import { tooManyUnlockAttempts } from "@/lib/rate-limit";
import { clearSessionCookie, createSessionToken, sessionCookie } from "@/lib/session";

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
    return jsonError(429, "Too many attempts. Wait a few minutes and try again.");
  }
  const body = (await request.json().catch(() => null)) as { code?: unknown; role?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const role = body?.role === "admin" ? "admin" : "viewer";
  if (code.length < 1 || code.length > 200) return jsonError(400, "Enter the password.");

  try {
    const adminMatch = await matchesAdminCode(code);
    const viewerMatch = role === "viewer" ? await matchesViewerCode(code) : false;
    if (role === "admin" && !adminMatch) return jsonError(401, "That password did not match.");
    if (role === "viewer" && !adminMatch && !viewerMatch) return jsonError(401, "That password did not match.");

    const sessionRole = adminMatch ? "admin" : "viewer";
    const token = await createSessionToken(sessionRole);
    const response = privateJson({ ok: true, isAdmin: sessionRole === "admin" });
    response.headers.append("set-cookie", sessionCookie(token, request));
    return response;
  } catch (error) {
    console.error(error);
    return jsonError(503, "There was a server error. The password was not checked.");
  }
}

export async function DELETE(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const response = privateJson({ ok: true });
  response.headers.append("set-cookie", clearSessionCookie(request));
  return response;
}
