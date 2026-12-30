import { privateJson } from "@/lib/auth";
import { codesReady } from "@/lib/passwords";
import { readSession } from "@/lib/session";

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
