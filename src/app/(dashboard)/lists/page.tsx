import { asc, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { saveList } from "@/actions/contacts";
import { ListForm } from "@/components/contacts/list-form";
import { Card, Empty, H2, PageTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { lists } from "@/lib/db/schema";
import { pct } from "@/lib/format";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Lists" };

export default async function ListsPage() {
  const rows = await db
    .select({
      l: lists,
      members: sql<number>`(select count(*) from list_members m where m.list_id = ${ref.lists})`,
      sent: sql<number>`(select count(*) from recipients r join list_members m on m.contact_id = r.contact_id where m.list_id = ${ref.lists} and r.status not in ('queued','failed'))`,
      opened: sql<number>`(select count(*) from recipients r join list_members m on m.contact_id = r.contact_id where m.list_id = ${ref.lists} and r.first_opened_at is not null)`,
    })
    .from(lists)
    .orderBy(asc(lists.name));
  return (
    <>
      <PageTitle title="Lists" sub="Group contacts to send a release to them together" />
      <div className="flex flex-wrap items-start gap-2.5">
        <section className="grid min-w-0 flex-[3_1_520px] gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
          {rows.length === 0 && <div className="col-span-full"><Empty title="No lists yet">Create one here, then add contacts from Contacts.</Empty></div>}
          {rows.map(({ l, ...s }) => (
            <Link key={l.id} href={`/lists/${l.id}`} className="rounded-[14px] border border-line bg-panel p-4 hover:border-line-strong">
              <div className="text-sm font-semibold">{l.name}</div>
              {l.description && <div className="mt-0.5 line-clamp-2 text-muted">{l.description}</div>}
              <div className="mt-3 flex gap-5 border-t border-row pt-3">
                <div><div className="tabular text-[15px] font-semibold">{s.members}</div><div className="text-xs text-muted">contacts</div></div>
                <div><div className="tabular text-[15px] font-semibold">{pct(s.opened, s.sent)}</div><div className="text-xs text-muted">open rate</div></div>
              </div>
            </Link>
          ))}
        </section>
        <Card className="min-w-[280px] flex-[1_1_300px]">
          <H2 className="mb-3">New list</H2>
          <ListForm action={saveList.bind(null, null)} submit="Create list" />
        </Card>
      </div>
    </>
  );
}
