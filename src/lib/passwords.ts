import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { sql } from "./db";

const VIEWER_ENV = "CHALLENGE_VIEWER_CODE";
const ADMIN_ENV = "CHALLENGE_ADMIN_CODE";
/** Local/e2e only — never valid once the app is published. */
const FORBIDDEN_PUBLISHED_CODES = new Set(["test-group", "test-admin"]);

function published(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

/** Drop copy-paste marks that phones and secret pages sometimes add. */
export function normalizeAccessCode(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function sameSecret(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

function rejectedOnPublishedHost(value: string): boolean {
  return published() && FORBIDDEN_PUBLISHED_CODES.has(value);
}

async function storedLocalCode(name: "local_viewer_code" | "local_admin_code"): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", [name]);
  if (existing[0]?.value) return existing[0].value;
  const value = randomBytes(12).toString("base64url");
  await sql(
    `insert into app_secrets (name, value) values ($1, $2)
     on conflict (name) do nothing`,
    [name, value],
  );
  const saved = await sql<{ value: string }>("select value from app_secrets where name = $1", [name]);
  return saved[0]?.value ?? value;
}

async function configuredCode(envName: string, localName: "local_viewer_code" | "local_admin_code"): Promise<string | null> {
  const fromEnv = normalizeAccessCode(process.env[envName] ?? "");
  if (fromEnv !== "") {
    if (rejectedOnPublishedHost(fromEnv)) return null;
    return fromEnv;
  }
  if (published()) return null;
  return storedLocalCode(localName);
}

async function rememberLocalCodes(viewer: string, admin: string): Promise<void> {
  if (published()) return;
  if ((process.env[VIEWER_ENV]?.trim() ?? "") !== "" || (process.env[ADMIN_ENV]?.trim() ?? "") !== "") return;
  await writeFile(".local-access.json", JSON.stringify({ viewer, admin }), { mode: 0o600 }).catch(() => undefined);
}

export async function codesReady(): Promise<boolean> {
  const [viewer, admin] = await Promise.all([
    configuredCode(VIEWER_ENV, "local_viewer_code"),
    configuredCode(ADMIN_ENV, "local_admin_code"),
  ]);
  if (viewer && admin && viewer !== admin) {
    await rememberLocalCodes(viewer, admin);
    return true;
  }
  return false;
}

export async function matchesViewerCode(candidate: string): Promise<boolean> {
  const normalized = normalizeAccessCode(candidate);
  if (normalized === "" || rejectedOnPublishedHost(normalized)) return false;
  const expected = await configuredCode(VIEWER_ENV, "local_viewer_code");
  if (!expected) return false;
  return sameSecret(normalized, expected);
}

export async function matchesAdminCode(candidate: string): Promise<boolean> {
  const normalized = normalizeAccessCode(candidate);
  if (normalized === "" || rejectedOnPublishedHost(normalized)) return false;
  const expected = await configuredCode(ADMIN_ENV, "local_admin_code");
  if (!expected) return false;
  return sameSecret(normalized, expected);
}

export async function sessionSecret(): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", ["session_secret"]);
  if (existing[0]?.value) return existing[0].value;
  const value = randomBytes(32).toString("hex");
  await sql(
    `insert into app_secrets (name, value) values ($1, $2)
     on conflict (name) do nothing`,
    ["session_secret", value],
  );
  const saved = await sql<{ value: string }>("select value from app_secrets where name = $1", ["session_secret"]);
  if (!saved[0]?.value) throw new Error("Session secret unavailable.");
  return saved[0].value;
}
