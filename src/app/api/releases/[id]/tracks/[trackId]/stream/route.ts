import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { tracks } from "@/lib/db/schema";
import { isAdmin } from "@/lib/session";
import { fileResponse } from "@/lib/storage";

/** The label listening to its own upload. */
export async function GET(req: Request, ctx: RouteContext<"/api/releases/[id]/tracks/[trackId]/stream">) {
  if (!(await isAdmin())) return new Response("Sign in first", { status: 401 });
  const { id, trackId } = await ctx.params;
  const [t] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.releaseId, id)));
  if (!t) return new Response("No such track", { status: 404 });
  return fileResponse(req, t.filePath, "audio/wav");
}
