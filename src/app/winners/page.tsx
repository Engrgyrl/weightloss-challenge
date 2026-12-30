import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/AppShell";
import { WinnersView } from "@/components/WinnersView";
import { readSession, SESSION_COOKIE } from "@/lib/session";

export const instant = false;

export default async function WinnersPage() {
  await io();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const request = new Request("http://local/", {
    headers: token ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` } : {},
  });
  const session = await readSession(request);
  if (session?.role !== "admin") redirect("/");
  return (
    <AppShell>
      <WinnersView />
    </AppShell>
  );
}
