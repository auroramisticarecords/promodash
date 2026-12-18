"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { contacts, feedback, recipients, trackRatings, tracks } from "@/lib/db/schema";
import { access } from "@/lib/promo";

const input = z.object({
  name: z.string().trim().min(1, "Add your name or artist name").max(160),
  rating: z.coerce.number().int().min(1, "Rate the release").max(5),
  comment: z.string().trim().min(2, "Write a few words").max(3000),
  willPlay: z.boolean(),
  favoriteTrackId: z.string().optional().transform((v) => v || null),
});

export type FeedbackState = { error?: string; ok?: boolean } | undefined;

/** Public: the DJ's feedback, keyed by their private link. Sending again updates it. */
export async function submitFeedback(token: string, _: FeedbackState, fd: FormData): Promise<FeedbackState> {
  const a = await access(token);
  if (!a.ok) return { error: "This promo link doesn't work any more." };
  const parsed = input.safeParse({
    name: fd.get("name") ?? "",
    rating: fd.get("rating") ?? 0,
    comment: fd.get("comment") ?? "",
    willPlay: fd.get("willPlay") === "on",
    favoriteTrackId: fd.get("favoriteTrackId") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const releaseTracks = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.releaseId, a.release.id));
  const valid = new Set(releaseTracks.map((t) => t.id));
  const fav = parsed.data.favoriteTrackId && valid.has(parsed.data.favoriteTrackId) ? parsed.data.favoriteTrackId : null;
  const perTrack = [...valid]
    .map((id) => [id, Number(fd.get(`track_${id}`) ?? 0)] as const)
    .filter(([, n]) => Number.isInteger(n) && n >= 1 && n <= 5);

  db.transaction((tx) => {
    const values = { ...parsed.data, favoriteTrackId: fav, recipientId: a.recipient.id, releaseId: a.release.id };
    const [row] = tx
      .insert(feedback)
      .values(values)
      .onConflictDoUpdate({ target: feedback.recipientId, set: { ...parsed.data, favoriteTrackId: fav, updatedAt: new Date() } })
      .returning({ id: feedback.id })
      .all();
    tx.delete(trackRatings).where(eq(trackRatings.feedbackId, row!.id)).run();
    for (const [trackId, rating] of perTrack) tx.insert(trackRatings).values({ feedbackId: row!.id, trackId, rating }).run();
  });
  revalidatePath(`/p/${token}`);
  revalidatePath(`/releases/${a.release.id}`);
  return { ok: true };
}

/** Public: the "Unsubscribe" link in the email footer. */
export async function unsubscribe(token: string) {
  const [r] = await db.select({ contactId: recipients.contactId }).from(recipients).where(eq(recipients.token, token));
  if (r) await db.update(contacts).set({ emailStatus: "unsubscribed" }).where(eq(contacts.id, r.contactId));
  revalidatePath(`/u/${token}`);
}
