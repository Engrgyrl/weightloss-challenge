import { requireIdentity, requireTeamRole, type VerifiedIdentity } from "../../cursor/identity";
import { listCoRefEmails, type AppStage } from "./store";

const OWNER_USER_ID = 291641270;
const OWNER_EMAIL = "tfails@wilsonelectronics.com";

export type { AppStage };

export type Viewer = {
  identity: VerifiedIdentity;
  stage: AppStage;
  name: string;
  email: string;
  isAdmin: boolean;
  simulated: boolean;
};

function jsonError(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "cache-control": "private, no-store" } },
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isLocalDev(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") === "" && (process.env.VERCEL?.trim() ?? "") === "";
}

export function isOwner(identity: VerifiedIdentity): boolean {
  if (identity.kind !== "person") return false;
  if (identity.userId === OWNER_USER_ID) return true;
  return identity.emailVerified && normalizeEmail(identity.email) === OWNER_EMAIL;
}

export async function isAppAdmin(identity: VerifiedIdentity, stage: AppStage): Promise<boolean> {
  if (identity.kind !== "person") return false;
  if (isLocalDev()) return true;
  if (isOwner(identity)) return true;
  if (!identity.emailVerified || identity.email.trim() === "") return false;
  const emails = await listCoRefEmails(stage);
  return emails.includes(normalizeEmail(identity.email));
}

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind !== "person") {
    return jsonError(403, "This challenge is for signed-in team members.");
  }
  if (identity.appVisibility === "team") {
    const team = requireTeamRole(identity, ["admin", "member"]);
    if (team instanceof Response) return team;
  }
  const stage = identity.stage;
  const isAdmin = await isAppAdmin(identity, stage);
  return {
    identity,
    stage,
    name: identity.name.trim() || identity.email || "Team member",
    email: identity.email,
    isAdmin,
    simulated: identity.simulated,
  };
}

export async function requireAdmin(request: Request): Promise<Viewer | Response> {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!viewer.isAdmin) return jsonError(403, "Admin access is required.");
  return viewer;
}

export function privateJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export { jsonError, normalizeEmail, OWNER_EMAIL };
