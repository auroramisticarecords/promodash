import { eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { releases, tracks } from "@/lib/db/schema";
import { isAdmin } from "@/lib/session";
import { abs, removeFile, saveStream, TooLarge } from "@/lib/storage";
import { analyzeWav, NotWav } from "@/lib/wav";

const MAX_BYTES = 600 * 1024 * 1024;

/**
 * Upload one WAV: the raw file as the request body, its name in the X-File-Name header.
 * Streamed to disk, then read for length, format and waveform.
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/releases/[id]/tracks">) {
  if (!(await isAdmin())) return new Response("Sign in first", { status: 401 });
  const { id } = await ctx.params;
  const [release] = await db.select({ id: releases.id }).from(releases).where(eq(releases.id, id));
  if (!release) return new Response("No such release", { status: 404 });
  if (!req.body) return new Response("Send the WAV file as the body", { status: 400 });
  const fileName = decodeURIComponent(req.headers.get("x-file-name") ?? "track.wav").slice(0, 200);
  const trackId = crypto.randomUUID();
  const path = `releases/${id}/tracks/${trackId}.wav`;
  let size: number;
  try {
    size = await saveStream(path, req.body, MAX_BYTES);
  } catch (e) {
    if (e instanceof TooLarge) return new Response("WAV files up to 600 MB", { status: 413 });
    throw e;
  }
  let info;
  try {
    info = await analyzeWav(abs(path));
  } catch (e) {
    await removeFile(path);
    if (e instanceof NotWav) return new Response(e.message, { status: 415 });
    throw e;
  }
  const [{ last } = { last: 0 }] = await db.select({ last: max(tracks.position) }).from(tracks).where(eq(tracks.releaseId, id));
  // "01 Artist - Title (Extended Mix).wav" → title "Title", version "Extended Mix", artist "Artist".
  const base = fileName.replace(/\.wav$/i, "").replace(/^\d+[\s._-]+/, "");
  const vm = /\(([^)]+)\)\s*$/.exec(base);
  const [maybeArtist, maybeTitle] = base.replace(/\([^)]+\)\s*$/, "").split(/\s+-\s+/, 2);
  const [track] = await db
    .insert(tracks)
    .values({
      id: trackId,
      releaseId: id,
      position: (last ?? 0) + 1,
      title: (maybeTitle ?? maybeArtist ?? base).trim() || "Untitled",
      artist: maybeTitle ? maybeArtist!.trim() : "",
      version: vm?.[1] ?? "Original Mix",
      filePath: path,
      fileName,
      fileSize: size,
      durationSec: info.durationSec,
      sampleRate: info.sampleRate,
      bitDepth: info.bitDepth,
      peaks: info.peaks,
    })
    .returning();
  revalidatePath(`/releases/${id}`, "layout");
  return Response.json(track);
}
