import { access, trackOf } from "@/lib/promo";
import { fileResponse } from "@/lib/storage";

export async function GET(req: Request, ctx: RouteContext<"/api/p/[token]/tracks/[trackId]/stream">) {
  const { token, trackId } = await ctx.params;
  const a = await access(token);
  if (!a.ok) return new Response("This promo link doesn't work any more", { status: 403 });
  const t = await trackOf(a.release.id, trackId);
  if (!t) return new Response("No such track", { status: 404 });
  return fileResponse(req, t.filePath, "audio/wav");
}
