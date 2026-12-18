import "server-only";
import { and, avg, count, countDistinct, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "./db/index.ts";
import { campaigns, contacts, feedback, pageEvents, recipients, trackRatings, tracks } from "./db/schema.ts";
import { ref } from "./db/ref.ts";

/** Recipients whose email actually went out. */
const wentOut = sql`${recipients.status} not in ('queued', 'failed')`;

export type Funnel = {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
  visitors: number;
  views: number;
  plays: number;
  downloaders: number;
  downloads: number;
  responses: number;
  rating: number | null;
  willPlay: number;
};

/** Email and promo-page numbers for a release, or one campaign of it. */
export async function funnel(where: { releaseId?: string; campaignId?: string }): Promise<Funnel> {
  const scope = where.campaignId ? eq(recipients.campaignId, where.campaignId) : eq(recipients.releaseId, where.releaseId!);
  const [mail] = await db
    .select({
      sent: count(),
      delivered: sql<number>`sum(${recipients.deliveredAt} is not null or ${recipients.firstOpenedAt} is not null)`,
      opened: sql<number>`sum(${recipients.firstOpenedAt} is not null)`,
      clicked: sql<number>`sum(${recipients.firstClickedAt} is not null)`,
      bounced: sql<number>`sum(${recipients.status} = 'bounced')`,
      complained: sql<number>`sum(${recipients.status} = 'complained')`,
    })
    .from(recipients)
    .where(and(scope, wentOut));
  const [page] = await db
    .select({
      visitors: sql<number>`count(distinct case when ${pageEvents.type} = 'view' then ${pageEvents.recipientId} end)`,
      views: sql<number>`sum(${pageEvents.type} = 'view')`,
      plays: sql<number>`sum(${pageEvents.type} = 'play')`,
      downloaders: sql<number>`count(distinct case when ${pageEvents.type} = 'download' then ${pageEvents.recipientId} end)`,
      downloads: sql<number>`sum(${pageEvents.type} = 'download')`,
    })
    .from(pageEvents)
    .innerJoin(recipients, eq(recipients.id, pageEvents.recipientId))
    .where(scope);
  const [fb] = await db
    .select({ responses: count(), rating: avg(feedback.rating), willPlay: sql<number>`sum(${feedback.willPlay})` })
    .from(feedback)
    .innerJoin(recipients, eq(recipients.id, feedback.recipientId))
    .where(scope);
  const n = (v: unknown) => Number(v ?? 0);
  return {
    sent: n(mail?.sent),
    delivered: n(mail?.delivered),
    opened: n(mail?.opened),
    clicked: n(mail?.clicked),
    bounced: n(mail?.bounced),
    complained: n(mail?.complained),
    visitors: n(page?.visitors),
    views: n(page?.views),
    plays: n(page?.plays),
    downloaders: n(page?.downloaders),
    downloads: n(page?.downloads),
    responses: n(fb?.responses),
    rating: fb?.rating == null ? null : Math.round(Number(fb.rating) * 10) / 10,
    willPlay: n(fb?.willPlay),
  };
}

/** Per track: plays, downloads, average rating, times picked as favourite. */
export async function trackStats(releaseId: string) {
  const ts = await db.select().from(tracks).where(eq(tracks.releaseId, releaseId)).orderBy(tracks.position);
  const ev = await db
    .select({ trackId: pageEvents.trackId, plays: sql<number>`sum(${pageEvents.type} = 'play')`, downloads: sql<number>`sum(${pageEvents.type} = 'download')` })
    .from(pageEvents)
    .where(and(eq(pageEvents.releaseId, releaseId), isNotNull(pageEvents.trackId)))
    .groupBy(pageEvents.trackId);
  const ids = ts.map((t) => t.id);
  const ratings = ids.length
    ? await db.select({ trackId: trackRatings.trackId, rating: avg(trackRatings.rating), n: count() }).from(trackRatings).where(inArray(trackRatings.trackId, ids)).groupBy(trackRatings.trackId)
    : [];
  const favs = await db.select({ trackId: feedback.favoriteTrackId, n: count() }).from(feedback).where(eq(feedback.releaseId, releaseId)).groupBy(feedback.favoriteTrackId);
  return ts.map((t) => {
    const e = ev.find((x) => x.trackId === t.id);
    const r = ratings.find((x) => x.trackId === t.id);
    return {
      ...t,
      plays: Number(e?.plays ?? 0),
      downloads: Number(e?.downloads ?? 0),
      rating: r?.rating == null ? null : Math.round(Number(r.rating) * 10) / 10,
      ratings: Number(r?.n ?? 0),
      favourites: Number(favs.find((x) => x.trackId === t.id)?.n ?? 0),
    };
  });
}

export async function latestFeedback(releaseId: string, limit = 5) {
  return db
    .select({ id: feedback.id, name: feedback.name, rating: feedback.rating, comment: feedback.comment, willPlay: feedback.willPlay, createdAt: feedback.createdAt, contactName: contacts.name })
    .from(feedback)
    .innerJoin(recipients, eq(recipients.id, feedback.recipientId))
    .innerJoin(contacts, eq(contacts.id, recipients.contactId))
    .where(eq(feedback.releaseId, releaseId))
    .orderBy(desc(feedback.createdAt))
    .limit(limit);
}

export async function campaignsOf(releaseId: string) {
  return db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      status: campaigns.status,
      sentAt: campaigns.sentAt,
      sent: sql<number>`(select count(*) from ${recipients} r where r.campaign_id = ${ref.campaigns} and r.status not in ('queued','failed'))`,
      opened: sql<number>`(select count(*) from ${recipients} r where r.campaign_id = ${ref.campaigns} and r.first_opened_at is not null)`,
      downloaded: sql<number>`(select count(distinct e.recipient_id) from ${pageEvents} e join ${recipients} r on r.id = e.recipient_id where r.campaign_id = ${ref.campaigns} and e.type = 'download')`,
    })
    .from(campaigns)
    .where(eq(campaigns.releaseId, releaseId))
    .orderBy(desc(campaigns.createdAt));
}

/** Contacts who got a release but haven't opened any email for it yet. */
export async function notOpened(releaseId: string) {
  const [r] = await db
    .select({ n: countDistinct(recipients.contactId) })
    .from(recipients)
    .where(and(eq(recipients.releaseId, releaseId), wentOut, sql`${recipients.firstOpenedAt} is null`, sql`${recipients.status} not in ('bounced','complained')`));
  return Number(r?.n ?? 0);
}
