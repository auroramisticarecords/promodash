import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { db } from "./db/index.ts";
import { campaignLists, contacts, listMembers, recipients, type CampaignAudience } from "./db/schema.ts";
import { ref } from "./db/ref.ts";

/** Who a campaign would go to now: active contacts, each once, minus anyone already sent this campaign. */
export async function audienceOf(c: { id: string; releaseId: string; audience: CampaignAudience }) {
  if (c.audience === "not_opened") {
    return db
      .selectDistinct({ id: contacts.id, name: contacts.name, email: contacts.email })
      .from(recipients)
      .innerJoin(contacts, eq(contacts.id, recipients.contactId))
      .where(
        and(
          eq(recipients.releaseId, c.releaseId),
          notInArray(recipients.status, ["queued", "failed", "bounced", "complained"]),
          eq(contacts.emailStatus, "active"),
          // Nobody who opened any email for this release.
          sql`not exists (select 1 from recipients o where o.release_id = ${c.releaseId} and o.contact_id = ${ref.contacts} and o.first_opened_at is not null)`,
          sql`not exists (select 1 from recipients s where s.campaign_id = ${c.id} and s.contact_id = ${ref.contacts})`,
        ),
      );
  }
  return db
    .selectDistinct({ id: contacts.id, name: contacts.name, email: contacts.email })
    .from(campaignLists)
    .innerJoin(listMembers, eq(listMembers.listId, campaignLists.listId))
    .innerJoin(contacts, eq(contacts.id, listMembers.contactId))
    .where(and(eq(campaignLists.campaignId, c.id), eq(contacts.emailStatus, "active"), sql`not exists (select 1 from recipients s where s.campaign_id = ${c.id} and s.contact_id = ${ref.contacts})`));
}

