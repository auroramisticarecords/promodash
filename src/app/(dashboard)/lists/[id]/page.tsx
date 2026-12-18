import { asc, desc, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteList, removeFromList, saveList } from "@/actions/contacts";
import { ConfirmButton } from "@/components/confirm-button";
import { ListForm } from "@/components/contacts/list-form";
import { Avatar, btnDanger, btnPrimary, Card, Crumbs, H2, Kpis, Pill, Stars, td, th } from "@/components/ui";
import { db } from "@/lib/db";
import { campaignLists, campaigns, contacts, listMembers, lists } from "@/lib/db/schema";
import { pct, when } from "@/lib/format";
import { contactType, emailStatus } from "@/lib/labels";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "List" };

export default async function ListPage({ params }: PageProps<"/lists/[id]">) {
  const { id } = await params;
  const [list] = await db.select().from(lists).where(eq(lists.id, id));
  if (!list) notFound();
  const [members, sent] = await Promise.all([
    db
      .select({
        c: contacts,
        sent: sql<number>`(select count(*) from recipients r where r.contact_id = ${ref.contacts} and r.status not in ('queued','failed'))`,
        opened: sql<number>`(select count(*) from recipients r where r.contact_id = ${ref.contacts} and r.first_opened_at is not null)`,
        downloaded: sql<number>`(select count(distinct e.release_id) from page_events e join recipients r on r.id = e.recipient_id where r.contact_id = ${ref.contacts} and e.type = 'download')`,
        rating: sql<number | null>`(select round(avg(f.rating), 1) from feedback f join recipients r on r.id = f.recipient_id where r.contact_id = ${ref.contacts})`,
      })
      .from(listMembers)
      .innerJoin(contacts, eq(contacts.id, listMembers.contactId))
      .where(eq(listMembers.listId, id))
      .orderBy(asc(contacts.name)),
    db
      .select({
        id: campaigns.id,
        name: campaigns.name,
        sentAt: campaigns.sentAt,
        recipients: sql<number>`(select count(*) from recipients r where r.campaign_id = ${ref.campaigns})`,
        opened: sql<number>`(select count(*) from recipients r where r.campaign_id = ${ref.campaigns} and r.first_opened_at is not null)`,
        downloaded: sql<number>`(select count(distinct e.recipient_id) from page_events e join recipients r on r.id = e.recipient_id where r.campaign_id = ${ref.campaigns} and e.type = 'download')`,
      })
      .from(campaignLists)
      .innerJoin(campaigns, eq(campaigns.id, campaignLists.campaignId))
      .where(eq(campaignLists.listId, id))
      .orderBy(desc(campaigns.createdAt)),
  ]);
  const tot = members.reduce((a, m) => ({ sent: a.sent + m.sent, opened: a.opened + m.opened, dl: a.dl + m.downloaded }), { sent: 0, opened: 0, dl: 0 });
  const rated = members.filter((m) => m.rating != null);
  const inactive = members.filter((m) => m.c.emailStatus !== "active").length;
  return (
    <>
      <Crumbs items={[["Lists", "/lists"], [list.name]]}>
        <Link href={`/contacts?list=${id}`} className="inline-flex h-[34px] items-center rounded-[9px] border border-line-strong bg-panel px-3.5 font-medium hover:bg-band">Add contacts</Link>
        <Link href={`/campaigns/new?list=${id}`} className={btnPrimary}>Send a campaign</Link>
      </Crumbs>
      <Kpis
        min={140}
        items={[
          ["Contacts", members.length, inactive ? `${inactive} not receiving email` : "all receiving email"],
          ["Open rate", pct(tot.opened, tot.sent), "across their emails"],
          ["Downloads", tot.dl, "releases downloaded"],
          ["Avg rating", rated.length ? Math.round((rated.reduce((s, m) => s + m.rating!, 0) / rated.length) * 10) / 10 : "—", `${rated.length} people rated`],
        ]}
      />
      <div className="flex flex-wrap items-start gap-2.5">
        <Card className="min-w-0 flex-[3_1_520px]">
          <H2>Members</H2>
          <div className="mt-1.5 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse">
              <thead><tr><th className={th}>Name</th><th className={th}>Type</th><th className={`${th} text-right!`}>Opened</th><th className={th}>Avg rating given</th><th className={th}>Email</th><th className={th}><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {members.map(({ c, ...s }) => (
                  <tr key={c.id}>
                    <td className={td}><Link href={`/contacts?id=${c.id}`} className="flex items-center gap-2.5"><Avatar name={c.name} /><span className="font-medium hover:underline">{c.name}</span></Link></td>
                    <td className={td}>{contactType[c.type]}{c.country ? ` · ${c.country}` : ""}</td>
                    <td className={`${td} tabular text-right`}>{s.sent ? `${s.opened}/${s.sent}` : "—"}</td>
                    <td className={td}>{s.rating ? <Stars n={s.rating} /> : <span className="text-muted">—</span>}</td>
                    <td className={td}><Pill tone={emailStatus[c.emailStatus][1]}>{emailStatus[c.emailStatus][0]}</Pill></td>
                    <td className={`${td} text-right`}>
                      <form action={removeFromList.bind(null, id, c.id)}><button className="h-7 rounded-lg border border-line-strong px-2.5 text-xs font-medium hover:bg-band">Remove</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {members.length === 0 && <p className="py-4 text-muted">No one yet. <Link href="/contacts" className="text-accent-text underline">Pick people in Contacts</Link> and add them here.</p>}
          </div>
        </Card>
        <div className="flex min-w-[280px] flex-[1_1_300px] flex-col gap-2.5">
          <Card>
            <H2 className="mb-3">List details</H2>
            <ListForm action={saveList.bind(null, id)} name={list.name} description={list.description} submit="Save" />
            <form action={deleteList.bind(null, id)} className="mt-3 border-t border-row pt-3">
              <ConfirmButton className={btnDanger} message={`Delete the list "${list.name}"? The contacts stay.`}>Delete list</ConfirmButton>
            </form>
          </Card>
          <Card>
            <H2>Campaigns sent to this list</H2>
            {sent.length === 0 && <p className="mt-2 text-muted">None yet.</p>}
            {sent.map((c) => (
              <Link key={c.id} href={`/campaigns/${c.id}`} className="block border-b border-row py-2.5 last:border-0">
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-muted">{when(c.sentAt)} · {c.recipients} sent · {pct(c.opened, c.recipients)} opened · {c.downloaded} downloads</div>
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
