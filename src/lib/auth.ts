import { codesReady } from "./passwords";
import { readSession, type SessionRole } from "./session";
import type { AppStage } from "./store";

export type { AppStage };

export const STAGE: AppStage = "production";

export type Viewer = {
  stage: AppStage;
  name: string;
  isAdmin: boolean;
  role: SessionRole;
};

export function jsonError(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "cache-control": "private, no-store" } },
  );
}

export function privateJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function rejectCrossSite(request: Request): Response | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return jsonError(403, "Cross-site requests are not allowed.");
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return jsonError(403, "Cross-site requests are not allowed.");
  return null;
}

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  if (!(await codesReady())) {
    return jsonError(503, "This challenge is locked until its access codes are configured.");
  }
  const session = await readSession(request);
  if (!session) return jsonError(401, "Enter the group password.");
  return {
    stage: STAGE,
    name: session.role === "admin" ? "Ref" : "Participant",
    isAdmin: session.role === "admin",
    role: session.role,
  };
}

export async function requireAdmin(request: Request): Promise<Viewer | Response> {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!viewer.isAdmin) return jsonError(403, "Admin access is required.");
  return viewer;
}
