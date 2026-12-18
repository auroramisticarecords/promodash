import { z } from "zod";
import { access, record, trackOf } from "@/lib/promo";

/** The player reports the first play of each track per visit. */
export async function POST(req: Request, ctx: RouteContext<"/api/p/[token]/play">) {
  const { token } = await ctx.params;
  const a = await access(token);
  if (!a.ok) return new Response(null, { status: 403 });
  const body = z.object({ trackId: z.string() }).safeParse(await req.json().catch(() => null));
  if (!body.success || !(await trackOf(a.release.id, body.data.trackId))) return new Response(null, { status: 400 });
  await record(a.recipient.id, a.release.id, "play", body.data.trackId);
  return new Response(null, { status: 204 });
}
