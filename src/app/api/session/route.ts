import { privateJson } from "@/lib/auth";
import { codesReady } from "@/lib/passwords";
import { readSession } from "@/lib/session";

export async function GET(request: Request) {
  const ready = await codesReady();
  const session = ready ? await readSession(request) : null;
  return privateJson({
    ready,
    unlocked: session != null,
    isAdmin: session?.role === "admin",
  });
}
