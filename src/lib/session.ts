import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { buildWeeks } from "./challenge";
import { sql } from "./db";
import { sessionSecret } from "./passwords";
import { getChallengeSettings } from "./store";

export const SESSION_COOKIE = "wl_session";
const ADMIN_SESSION_SECONDS = 12 * 60 * 60;
const PARTICIPANT_GRACE_SECONDS = 14 * 24 * 60 * 60;
const PARTICIPANT_MIN_SECONDS = 7 * 24 * 60 * 60;

export type SessionRole = "viewer" | "admin";

type SessionPayload = {
  role: SessionRole;
  exp: number;
  sid: string;
};

function encode(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export async function sessionExpiry(role: SessionRole): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  if (role === "admin") return now + ADMIN_SESSION_SECONDS;
  const settings = await getChallengeSettings("production");
  const endDate = buildWeeks(settings)[6]?.date;
  const endSeconds = endDate ? Math.floor(Date.parse(`${endDate}T23:59:59Z`) / 1000) : now;
  return Math.max(endSeconds + PARTICIPANT_GRACE_SECONDS, now + PARTICIPANT_MIN_SECONDS);
}

export async function createSessionToken(role: SessionRole): Promise<{ token: string; maxAge: number }> {
  const exp = await sessionExpiry(role);
  const payload: SessionPayload = {
    role,
    exp,
    sid: randomBytes(16).toString("hex"),
  };
  const body = encode(JSON.stringify(payload));
  const signature = sign(body, await sessionSecret());
  return {
    token: `${body}.${signature}`,
    maxAge: Math.max(1, exp - Math.floor(Date.now() / 1000)),
  };
}

async function revoked(sid: string): Promise<boolean> {
  const rows = await sql<{ sid: string }>(
    "select sid from revoked_sessions where sid = $1 and expires_at > now()",
    [sid],
  );
  return rows.length > 0;
}

export async function revokeSession(session: SessionPayload): Promise<void> {
  await sql(
    `insert into revoked_sessions (sid, expires_at) values ($1, to_timestamp($2))
     on conflict (sid) do nothing`,
    [session.sid, session.exp],
  );
  await sql("delete from revoked_sessions where expires_at <= now()");
}

export async function readSession(request: Request): Promise<SessionPayload | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body, await sessionSecret());
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(decode(body)) as SessionPayload;
    if (payload.role !== "viewer" && payload.role !== "admin") return null;
    if (!Number.isInteger(payload.exp) || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (typeof payload.sid !== "string" || payload.sid.length < 16) return null;
    if (await revoked(payload.sid)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookie(token: string, request: Request, maxAge: number): string {
  const secure = new URL(request.url).protocol === "https:" || (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(request: Request): string {
  const secure = new URL(request.url).protocol === "https:" || (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const parts = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
