import { privateJson } from "@/lib/auth";

function lengthOf(name: string): number {
  return process.env[name]?.trim().length ?? 0;
}

export async function GET() {
  const viewer = process.env.CHALLENGE_VIEWER_CODE?.trim() ?? "";
  const admin = process.env.CHALLENGE_ADMIN_CODE?.trim() ?? "";
  return privateJson({
    published: (process.env.CURSOR_APP_ID?.trim() ?? "") !== "",
    database: (process.env.DATABASE_URL?.trim() ?? "") !== "",
    viewerSet: viewer !== "",
    adminSet: admin !== "",
    viewerLength: lengthOf("CHALLENGE_VIEWER_CODE"),
    adminLength: lengthOf("CHALLENGE_ADMIN_CODE"),
    codesDiffer: viewer !== "" && admin !== "" && viewer !== admin,
  });
}
