"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { releases, tracks, type ReleaseStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";
import { removeDir, removeFile } from "@/lib/storage";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).transform((v) => v || null);
const releaseInput = z.object({
  artist: z.string().trim().max(200),
  title: z.string().trim().min(1, "Give the release a title").max(200),
  catalogNumber: z.string().trim().max(40),
  releaseDate: date,
  genre: z.string().trim().max(80),
  label: z.string().trim().max(120),
  description: z.string().trim().max(4000),
  promoExpiresOn: date,
  requireFeedback: z.boolean(),
  showFeedbackSummary: z.boolean(),
});

export type FormState = { error?: string; ok?: boolean } | undefined;

function readRelease(fd: FormData) {
  return releaseInput.safeParse({
    artist: fd.get("artist") ?? "",
    title: fd.get("title") ?? "",
    catalogNumber: fd.get("catalogNumber") ?? "",
    releaseDate: fd.get("releaseDate") ?? "",
    genre: fd.get("genre") ?? "",
    label: fd.get("label") ?? "",
    description: fd.get("description") ?? "",
    promoExpiresOn: fd.get("promoExpiresOn") ?? "",
    requireFeedback: fd.get("requireFeedback") === "on",
    showFeedbackSummary: fd.get("showFeedbackSummary") === "on",
  });
}

export async function createRelease(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = readRelease(fd);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const [r] = await db.insert(releases).values(parsed.data).returning({ id: releases.id });
  redirect(`/releases/${r!.id}/edit`);
}

export async function updateRelease(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = readRelease(fd);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  await db.update(releases).set(parsed.data).where(eq(releases.id, id));
  revalidatePath(`/releases/${id}`, "layout");
  return { ok: true };
}

export async function setReleaseStatus(id: string, status: ReleaseStatus) {
  await requireAdmin();
  await db.update(releases).set({ status }).where(eq(releases.id, id));
  revalidatePath("/releases", "layout");
}

export async function deleteRelease(id: string) {
  await requireAdmin();
  await db.delete(releases).where(eq(releases.id, id));
  await removeDir(`releases/${id}`);
  revalidatePath("/releases");
  redirect("/releases");
}

const trackInput = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().max(200),
  version: z.string().trim().max(120),
  bpm: z.string().trim().regex(/^\d{0,3}$/).transform((v) => (v ? Number(v) : null)),
  musicalKey: z.string().trim().max(8).transform((v) => v || null),
});

export async function updateTrack(trackId: string, fd: FormData) {
  await requireAdmin();
  const parsed = trackInput.safeParse(Object.fromEntries(["title", "artist", "version", "bpm", "musicalKey"].map((k) => [k, fd.get(k) ?? ""])));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the track details" };
  const [t] = await db.update(tracks).set(parsed.data).where(eq(tracks.id, trackId)).returning({ releaseId: tracks.releaseId });
  if (t) revalidatePath(`/releases/${t.releaseId}`, "layout");
  return { ok: true };
}

export async function deleteTrack(trackId: string) {
  await requireAdmin();
  const [t] = await db.delete(tracks).where(eq(tracks.id, trackId)).returning();
  if (!t) return;
  await removeFile(t.filePath);
  // Close the gap in the numbering.
  const rest = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.releaseId, t.releaseId)).orderBy(tracks.position);
  db.transaction((tx) => rest.forEach((r, i) => tx.update(tracks).set({ position: i + 1 }).where(eq(tracks.id, r.id)).run()));
  revalidatePath(`/releases/${t.releaseId}`, "layout");
}

export async function moveTrack(releaseId: string, trackId: string, dir: -1 | 1) {
  await requireAdmin();
  const list = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.releaseId, releaseId)).orderBy(tracks.position);
  const i = list.findIndex((t) => t.id === trackId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  const ids = list.map((t) => t.id);
  db.transaction((tx) => ids.forEach((id, k) => tx.update(tracks).set({ position: k + 1 }).where(and(eq(tracks.id, id), inArray(tracks.id, ids))).run()));
  revalidatePath(`/releases/${releaseId}`, "layout");
}
