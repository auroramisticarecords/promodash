import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { releases } from "@/lib/db/schema";
import { fileResponse } from "@/lib/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Release artwork. Public on purpose: it appears in emails and on promo pages. */
export async function GET(req: Request, ctx: RouteContext<"/api/files/cover/[releaseId]">) {
  const { releaseId } = await ctx.params;
  const [r] = await db.select({ coverPath: releases.coverPath }).from(releases).where(eq(releases.id, releaseId));
  if (!r?.coverPath) return new Response("No cover", { status: 404 });
  const ext = r.coverPath.split(".").pop() ?? "jpg";
  // The URL stays the same when the artwork is replaced, so cache only briefly.
  return fileResponse(req, r.coverPath, TYPES[ext] ?? "application/octet-stream", { cache: "public, max-age=300" });
}
