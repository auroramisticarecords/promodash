import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { after } from "next/server";
import { PromoMessage, PromoView } from "@/components/promo/promo-view";
import { db } from "@/lib/db";
import { tracks } from "@/lib/db/schema";
import { access, feedbackOf, record } from "@/lib/promo";

// Private links: keep them out of search engines and previews.
export const metadata: Metadata = { title: "Promo", robots: { index: false, follow: false } };

export default async function PromoPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const a = await access(token);
  if (!a.ok) {
    if (a.reason === "expired") return <PromoMessage title="This promo has ended">The private link for {a.release?.title} has expired. Get in touch with the label if you&apos;d still like to hear it.</PromoMessage>;
    if (a.reason === "closed") return <PromoMessage title="This promo is closed">The label has closed the promo for {a.release?.title}.</PromoMessage>;
    return <PromoMessage title="Link not found">This promo link isn&apos;t valid. Check that you copied the whole link from the email.</PromoMessage>;
  }
  const [list, fb] = await Promise.all([db.select().from(tracks).where(eq(tracks.releaseId, a.release.id)).orderBy(tracks.position), feedbackOf(a.recipient.id)]);
  // Count the visit after responding, so it never slows the page down.
  after(() => record(a.recipient.id, a.release.id, "view"));
  return <PromoView release={a.release} tracks={list} mode={{ kind: "live", token, contactName: a.contact.name, feedback: fb }} />;
}
