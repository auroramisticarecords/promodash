import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { releases } from "@/lib/db/schema";
import { isAdmin } from "@/lib/session";
import { removeFile, saveBuffer } from "@/lib/storage";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Upload the release artwork (multipart field "file"). */
export async function POST(req: Request, ctx: RouteContext<"/api/releases/[id]/cover">) {
  if (!(await isAdmin())) return new Response("Sign in first", { status: 401 });
  const { id } = await ctx.params;
  const [release] = await db.select().from(releases).where(eq(releases.id, id));
  if (!release) return new Response("No such release", { status: 404 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return new Response("Send an image as 'file'", { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return new Response("Use a JPEG, PNG or WebP image", { status: 415 });
  if (file.size > 15 * 1024 * 1024) return new Response("Images up to 15 MB", { status: 413 });
  const path = `releases/${id}/cover-${Date.now()}.${ext}`;
  await saveBuffer(path, Buffer.from(await file.arrayBuffer()));
  if (release.coverPath) await removeFile(release.coverPath);
  await db.update(releases).set({ coverPath: path }).where(eq(releases.id, id));
  revalidatePath(`/releases/${id}`, "layout");
  return Response.json({ ok: true });
}
