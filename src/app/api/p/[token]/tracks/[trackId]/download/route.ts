import { access, downloadName, feedbackOf, record, trackOf } from "@/lib/promo";
import { fileResponse } from "@/lib/storage";

export async function GET(req: Request, ctx: RouteContext<"/api/p/[token]/tracks/[trackId]/download">) {
  const { token, trackId } = await ctx.params;
  const a = await access(token);
  if (!a.ok) return new Response("This promo link doesn't work any more", { status: 403 });
  if (a.release.requireFeedback && !(await feedbackOf(a.recipient.id))) return new Response("Leave your feedback first, then the download unlocks", { status: 403 });
  const t = await trackOf(a.release.id, trackId);
  if (!t) return new Response("No such track", { status: 404 });
  // Count a download once per request that starts at the beginning (not for resumed ranges).
  const range = req.headers.get("range");
  if (!range || /^bytes=0-/.test(range)) await record(a.recipient.id, a.release.id, "download", t.id);
  return fileResponse(req, t.filePath, "audio/wav", { download: downloadName(t) });
}
