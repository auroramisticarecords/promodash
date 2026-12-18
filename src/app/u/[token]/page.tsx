import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { unsubscribe } from "@/actions/promo";
import { PromoMessage } from "@/components/promo/promo-view";
import { db } from "@/lib/db";
import { contacts, recipients } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default async function UnsubscribePage({ params }: PageProps<"/u/[token]">) {
  const { token } = await params;
  const [row] = await db.select({ status: contacts.emailStatus, email: contacts.email }).from(recipients).innerJoin(contacts, eq(contacts.id, recipients.contactId)).where(eq(recipients.token, token));
  if (!row) return <PromoMessage title="Link not found">This unsubscribe link isn&apos;t valid.</PromoMessage>;
  if (row.status === "unsubscribed") return <PromoMessage title="You're unsubscribed">{row.email} won&apos;t get promos from Aurora Mística any more.</PromoMessage>;
  return (
    <PromoMessage title="Stop getting promos?">
      {row.email} will no longer receive new releases from Aurora Mística.
      <form action={unsubscribe.bind(null, token)} className="mt-6">
        <button className="h-12 bg-p-fg px-8 font-display text-xs tracking-[0.3em] text-p-bg">UNSUBSCRIBE</button>
      </form>
    </PromoMessage>
  );
}
