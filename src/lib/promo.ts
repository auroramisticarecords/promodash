import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db/index.ts";
import { contacts, feedback, pageEvents, recipients, releases, trackRatings, tracks, type PageEventType } from "./db/schema.ts";
import { forwardStatus } from "./recipient-status.ts";

export type PromoAccess =
  | { ok: true; recipient: typeof recipients.$inferSelect; contact: typeof contacts.$inferSelect; release: typeof releases.$inferSelect }
  | { ok: false; reason: "invalid" | "closed" | "expired"; release?: typeof releases.$inferSelect };

/** Who a promo link belongs to, and whether it still works. */
export async function access(token: string): Promise<PromoAccess> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { ok: false, reason: "invalid" };
  const [row] = await db
    .select({ recipient: recipients, contact: contacts, release: releases })
    .from(recipients)
    .innerJoin(contacts, eq(contacts.id, recipients.contactId))
    .innerJoin(releases, eq(releases.id, recipients.releaseId))
    .where(eq(recipients.token, token));
  if (!row) return { ok: false, reason: "invalid" };
  if (row.release.status !== "live") return { ok: false, reason: "closed", release: row.release };
  // Links work through the whole expiry day, Lisbon time is close enough to UTC for a date.
  if (row.release.promoExpiresOn && new Date().toISOString().slice(0, 10) > row.release.promoExpiresOn) return { ok: false, reason: "expired", release: row.release };
  return { ok: true, ...row };
}

export async function record(recipientId: string, releaseId: string, type: PageEventType, trackId: string | null = null) {
  await db.insert(pageEvents).values({ recipientId, releaseId, type, trackId });
  if (type === "view") {
    // Arriving through the link is a click, even when the mail app hid it from Resend.
    const now = Date.now();
    await db
      .update(recipients)
      .set({ firstOpenedAt: sql`coalesce(${recipients.firstOpenedAt}, ${now})`, firstClickedAt: sql`coalesce(${recipients.firstClickedAt}, ${now})`, status: forwardStatus("clicked") })
      .where(eq(recipients.id, recipientId));
  }
}

export async function trackOf(releaseId: string, trackId: string) {
  const [t] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.releaseId, releaseId)));
  return t;
}

export async function feedbackOf(recipientId: string) {
  const [f] = await db.select().from(feedback).where(eq(feedback.recipientId, recipientId));
  if (!f) return null;
  const ratings = await db.select().from(trackRatings).where(eq(trackRatings.feedbackId, f.id));
  return { ...f, trackRatings: Object.fromEntries(ratings.map((r) => [r.trackId, r.rating])) as Record<string, number> };
}

/** "01 Artist - Title (Version).wav", safe for every file system. */
export const downloadName = (t: { position: number; artist: string; title: string; version: string }) =>
  `${String(t.position).padStart(2, "0")} ${[t.artist, t.title].filter(Boolean).join(" - ")}${t.version ? ` (${t.version})` : ""}.wav`.replace(/[\\/:*?"<>|]+/g, "");
