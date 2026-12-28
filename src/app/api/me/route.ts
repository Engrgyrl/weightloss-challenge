import { privateJson, requireViewer } from "@/lib/auth";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return privateJson({
    name: viewer.name,
    isAdmin: viewer.isAdmin,
    simulated: viewer.simulated,
  });
}
