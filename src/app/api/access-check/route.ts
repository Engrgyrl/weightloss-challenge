import { privateJson } from "@/lib/auth";

const FORBIDDEN = new Set(["test-group", "test-admin"]);

function inspect(name: string) {
  const raw = process.env[name] ?? "";
  const trimmed = raw.trim();
  return {
    set: trimmed !== "",
    length: trimmed.length,
    rawLength: raw.length,
    trimmed: raw !== trimmed,
    forbidden: FORBIDDEN.has(trimmed),
    lettersOnly: /^[A-Za-z]+$/.test(trimmed),
    digitsOnly: /^[0-9]+$/.test(trimmed),
    hasUpper: /[A-Z]/.test(trimmed),
    hasLower: /[a-z]/.test(trimmed),
    hasDigit: /[0-9]/.test(trimmed),
    hasSymbol: /[^A-Za-z0-9]/.test(trimmed),
    quoted: (trimmed.startsWith("\"") && trimmed.endsWith("\"")) || (trimmed.startsWith("'") && trimmed.endsWith("'")),
  };
}

export async function GET(request: Request) {
  const viewer = inspect("CHALLENGE_VIEWER_CODE");
  const admin = inspect("CHALLENGE_ADMIN_CODE");
  const url = new URL(request.url);
  const cookieSeen = request.headers.get("cookie")?.includes("wl_cookie_probe=1") ?? false;
  const response = privateJson({
    published: (process.env.CURSOR_APP_ID?.trim() ?? "") !== "",
    database: (process.env.DATABASE_URL?.trim() ?? "") !== "",
    forwardedProto: request.headers.get("x-forwarded-proto"),
    requestProtocol: url.protocol,
    cookieSeen,
    viewer,
    admin,
    codesDiffer:
      viewer.set &&
      admin.set &&
      (process.env.CHALLENGE_VIEWER_CODE?.trim() ?? "") !== (process.env.CHALLENGE_ADMIN_CODE?.trim() ?? ""),
  });
  response.headers.append("set-cookie", "wl_cookie_probe=1; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=120");
  return response;
}
