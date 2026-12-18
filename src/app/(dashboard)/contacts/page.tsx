import { and, asc, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { addSelectedToList, deleteContact, reactivateContact, saveContact } from "@/actions/contacts";
import { ConfirmButton } from "@/components/confirm-button";
import { ContactForm } from "@/components/contacts/contact-form";
import { ImportForm } from "@/components/contacts/import-form";
import { Icon } from "@/components/icons";
import { Avatar, btn, btnDanger, btnPrimary, Card, cx, Empty, H2, PageTitle, Pill, Stars, td, th } from "@/components/ui";
import { db } from "@/lib/db";
import { campaigns, contacts, feedback, listMembers, lists, pageEvents, recipients, releases, tracks, type ContactType, type EmailStatus } from "@/lib/db/schema";
import { day, pct, when } from "@/lib/format";
import { contactType, emailStatus } from "@/lib/labels";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Contacts" };

const PAGE = 50;

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = str("q"), list = str("list"), type = str("type"), status = str("status"), selected = str("id");
  const page = Math.max(1, Number(str("page")) || 1);

  const where: SQL[] = [];
  if (q) where.push(or(like(contacts.name, `%${q}%`), like(contacts.email, `%${q}%`), like(contacts.country, `%${q}%`))!);
  if (type) where.push(eq(contacts.type, type as ContactType));
  if (status) where.push(eq(contacts.emailStatus, status as EmailStatus));
  if (list) where.push(sql`exists (select 1 from list_members m where m.contact_id = ${ref.contacts} and m.list_id = ${list})`);
  const filter = where.length ? and(...where) : undefined;

  const [allLists, [{ total }] = [{ total: 0 }], [{ suppressed }] = [{ suppressed: 0 }], rows] = await Promise.all([
    db.select().from(lists).orderBy(asc(lists.name)),
    db.select({ total: sql<number>`count(*)` }).from(contacts).where(filter),
    db.select({ suppressed: sql<number>`count(*)` }).from(contacts).where(sql`${contacts.emailStatus} != 'active'`),
    db
      .select({
        c: contacts,
        sent: sql<number>`(select count(*) from recipients r where r.contact_id = ${ref.contacts} and r.status not in ('queued','failed'))`,
        opened: sql<number>`(select count(*) from recipients r where r.contact_id = ${ref.contacts} and r.first_opened_at is not null)`,
        lastOpened: sql<number | null>`(select max(r.first_opened_at) from recipients r where r.contact_id = ${ref.contacts})`,
        responses: sql<number>`(select count(*) from feedback f join recipients r on r.id = f.recipient_id where r.contact_id = ${ref.contacts})`,
        rating: sql<number | null>`(select round(avg(f.rating), 1) from feedback f join recipients r on r.id = f.recipient_id where r.contact_id = ${ref.contacts})`,
        lists: sql<string | null>`(select group_concat(l.name, '|') from list_members m join lists l on l.id = m.list_id where m.contact_id = ${ref.contacts})`,
      })
      .from(contacts)
      .where(filter)
      .orderBy(asc(contacts.name))
      .limit(PAGE)
      .offset((page - 1) * PAGE),
  ]);

  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ q, list, type, status, ...extra }).filter(([, v]) => v));
    return `/contacts?${p}`;
  };
  const filterSelect = (name: string, label: string, value: string, options: [string, string][]) => (
    <select name={name} defaultValue={value} aria-label={label} className="input h-8! w-auto! pr-7!">
      <option value="">{label}: all</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <>
      <PageTitle title="Contacts" sub={`${total} ${q || list || type || status ? "match" : "people"}${suppressed ? ` · ${suppressed} not receiving email (bounced, spam or unsubscribed)` : ""}`}>
        <Link href={qs({ id: "import" })} className={btn}><Icon name="upload" size={14} />Import CSV</Link>
        <Link href={qs({ id: "new" })} className={btnPrimary}><Icon name="plus" size={14} />Add contact</Link>
      </PageTitle>
      <form className="flex flex-wrap items-center gap-2 px-1.5">
        <label className="relative w-[280px] max-w-full">
          <Icon name="search" size={14} className="absolute top-[11px] left-[11px] text-muted" />
          <input name="q" defaultValue={q} aria-label="Search contacts" placeholder="Search name, email or country" className="input pl-8!" />
        </label>
        {filterSelect("list", "List", list, allLists.map((l) => [l.id, l.name]))}
        {filterSelect("type", "Type", type, Object.entries(contactType))}
        {filterSelect("status", "Email", status, Object.entries(emailStatus).map(([k, [l]]) => [k, l]))}
        <button className={`${btn} h-8`}>Filter</button>
        {(q || list || type || status) && <Link href="/contacts" className="text-muted underline">Clear</Link>}
      </form>
      <div className="flex flex-wrap items-start gap-2.5">
        <Card className="min-w-0 flex-[3_1_620px] px-2 py-1.5">
          {rows.length === 0 ? (
            <div className="p-4"><Empty title={total || q ? "No contacts match" : "No contacts yet"}>Add people one by one or import a CSV.</Empty></div>
          ) : (
            <form action={addSelectedToList}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse">
                  <thead>
                    <tr>
                      <th className={th}><span className="sr-only">Select</span></th>
                      <th className={th}>Name</th><th className={th}>Type</th><th className={th}>Country</th><th className={th}>Lists</th>
                      <th className={th}>Last opened</th><th className={`${th} text-right!`}>Opened</th><th className={`${th} text-right!`}>Feedback</th>
                      <th className={th}>Avg rating given</th><th className={th}>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ c, ...s }) => (
                      <tr key={c.id} className={cx(c.id === selected && "bg-accent-soft")}>
                        <td className={`${td} w-7`}><input type="checkbox" name="ids" value={c.id} aria-label={`Select ${c.name}`} className="accent-[var(--accent)]" /></td>
                        <td className={td}>
                          <Link href={qs({ id: c.id, page: String(page) })} className="flex items-center gap-2.5">
                            <Avatar name={c.name} />
                            <span><span className="block font-medium hover:underline">{c.name}</span><span className="block text-xs text-muted">{c.email}</span></span>
                          </Link>
                        </td>
                        <td className={td}>{contactType[c.type]}</td>
                        <td className={td}>{c.country}</td>
                        <td className={td}><div className="flex flex-wrap gap-1">{s.lists?.split("|").map((l) => <Pill key={l}>{l}</Pill>)}</div></td>
                        <td className={`${td} text-fg-secondary`}>{s.lastOpened ? day(new Date(s.lastOpened)) : "Never"}</td>
                        <td className={`${td} tabular text-right`}>{s.sent ? `${s.opened}/${s.sent}` : "—"}</td>
                        <td className={`${td} tabular text-right`}>{s.responses}</td>
                        <td className={td}>{s.rating ? <Stars n={s.rating} /> : <span className="text-muted">—</span>}</td>
                        <td className={td}><Pill tone={emailStatus[c.emailStatus][1]}>{emailStatus[c.emailStatus][0]}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center gap-2 px-2 pt-2.5 pb-1.5 text-xs text-muted">
                <span>{(page - 1) * PAGE + 1}–{(page - 1) * PAGE + rows.length} of {total}</span>
                {page > 1 && <Link href={qs({ page: String(page - 1) })} className="text-accent-text">Previous</Link>}
                {page * PAGE < total && <Link href={qs({ page: String(page + 1) })} className="text-accent-text">Next</Link>}
                {allLists.length > 0 && (
                  <span className="ml-auto flex items-center gap-2">
                    Add selected to
                    <select name="listId" aria-label="List" className="input h-8! w-auto!">{allLists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                    <button className={`${btn} h-8`}>Add</button>
                  </span>
                )}
              </div>
            </form>
          )}
        </Card>
        {selected && <Side id={selected} lists={allLists} />}
      </div>
    </>
  );
}

async function Side({ id, lists: allLists }: { id: string; lists: (typeof lists.$inferSelect)[] }) {
  const panel = "min-w-[300px] max-w-[400px] flex-[1_1_320px]";
  if (id === "import") return <Card className={panel}><H2 className="mb-3">Import contacts</H2><ImportForm /></Card>;
  if (id === "new") return <Card className={panel}><H2 className="mb-3">New contact</H2><ContactForm action={saveContact.bind(null, null)} lists={allLists} memberOf={[]} /></Card>;
  const [c] = await db.select().from(contacts).where(eq(contacts.id, id));
  if (!c) return null;
  const [memberOf, mails, events, fbs] = await Promise.all([
    db.select({ listId: listMembers.listId }).from(listMembers).where(eq(listMembers.contactId, id)),
    db
      .select({ r: recipients, campaign: campaigns.name, release: releases.title })
      .from(recipients)
      .innerJoin(campaigns, eq(campaigns.id, recipients.campaignId))
      .innerJoin(releases, eq(releases.id, recipients.releaseId))
      .where(eq(recipients.contactId, id)),
    db
      .select({ type: pageEvents.type, at: pageEvents.createdAt, track: tracks.title, release: releases.title })
      .from(pageEvents)
      .innerJoin(recipients, eq(recipients.id, pageEvents.recipientId))
      .innerJoin(releases, eq(releases.id, pageEvents.releaseId))
      .leftJoin(tracks, eq(tracks.id, pageEvents.trackId))
      .where(eq(recipients.contactId, id))
      .orderBy(desc(pageEvents.createdAt))
      .limit(30),
    db
      .select({ f: feedback, release: releases.title })
      .from(feedback)
      .innerJoin(recipients, eq(recipients.id, feedback.recipientId))
      .innerJoin(releases, eq(releases.id, feedback.releaseId))
      .where(eq(recipients.contactId, id)),
  ]);
  type Item = { at: Date; what: string; detail: string; tone: "accent" | "info" | "muted" | "danger" };
  const items: Item[] = [];
  for (const { r, campaign, release } of mails) {
    if (r.sentAt) items.push({ at: r.sentAt, what: "Sent", detail: campaign, tone: "muted" });
    if (r.deliveredAt) items.push({ at: r.deliveredAt, what: "Delivered", detail: `${release} · Resend`, tone: "muted" });
    if (r.firstOpenedAt) items.push({ at: r.firstOpenedAt, what: "Opened email", detail: `${release}${r.openCount > 1 ? ` · ${r.openCount} times` : ""}`, tone: "info" });
    if (r.firstClickedAt) items.push({ at: r.firstClickedAt, what: "Clicked the promo link", detail: release, tone: "info" });
    if (r.bouncedAt) items.push({ at: r.bouncedAt, what: "Bounced", detail: r.error ?? release, tone: "danger" });
  }
  for (const e of events) {
    const what = { view: "Visited the promo page", play: "Played", download: "Downloaded" }[e.type];
    items.push({ at: e.at, what, detail: e.track ? `${e.track} · ${e.release}` : e.release, tone: e.type === "view" ? "muted" : "accent" });
  }
  for (const { f, release } of fbs) items.push({ at: f.createdAt, what: `Left feedback ${"★".repeat(f.rating)}`, detail: `${release} · “${f.comment.slice(0, 60)}${f.comment.length > 60 ? "…" : ""}”`, tone: "accent" });
  items.sort((a, b) => b.at.getTime() - a.at.getTime());
  const sent = mails.filter((m) => m.r.sentAt).length;
  const opened = mails.filter((m) => m.r.firstOpenedAt).length;
  const downloads = new Set(events.filter((e) => e.type === "download").map((e) => e.release)).size;
  const avgRating = fbs.length ? Math.round((fbs.reduce((s, x) => s + x.f.rating, 0) / fbs.length) * 10) / 10 : null;
  const dot = { accent: "bg-accent", info: "bg-info-fg", muted: "bg-faint", danger: "bg-danger-fg" };
  return (
    <Card className={panel}>
      <div className="flex items-center gap-3">
        <Avatar name={c.name} size={44} />
        <div className="min-w-0"><div className="text-base font-semibold">{c.name}</div><div className="truncate text-xs text-muted">{c.email}</div></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Pill tone="accent">{contactType[c.type]}</Pill>
        {c.country && <Pill>{c.country}</Pill>}
        <Pill tone={emailStatus[c.emailStatus][1]}>{emailStatus[c.emailStatus][0]}</Pill>
      </div>
      {c.emailStatus !== "active" && (
        <form action={reactivateContact.bind(null, c.id)} className="mt-3 rounded-[10px] bg-warn-bg p-3 text-warn-fg">
          This address is left out of campaigns. <button className="font-medium underline">Send to it again</button>
        </form>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {([[pct(opened, sent), "opened"], [downloads, "downloads"], [avgRating ?? "—", "avg rating"]] as const).map(([v, l]) => (
          <div key={l} className="rounded-[10px] bg-band px-1 py-2.5"><div className="text-lg font-semibold">{v}</div><div className="text-xs text-muted">{l}</div></div>
        ))}
      </div>
      <h3 className="mt-5 mb-1 text-[13px] font-semibold">Activity</h3>
      {items.length === 0 && <p className="text-muted">Nothing yet.</p>}
      <ul className="max-h-[320px] overflow-y-auto">
        {items.slice(0, 25).map((it, i) => (
          <li key={i} className="flex gap-2.5 py-1.5">
            <span className={cx("mt-1 size-2 shrink-0 rounded-full", dot[it.tone])} />
            <div className="min-w-0 flex-1"><div className="font-medium">{it.what}</div><div className="truncate text-xs text-muted">{it.detail}</div></div>
            <span className="text-xs whitespace-nowrap text-muted">{when(it.at)}</span>
          </li>
        ))}
      </ul>
      <h3 className="mt-5 mb-2 text-[13px] font-semibold">Details</h3>
      <ContactForm action={saveContact.bind(null, c.id)} contact={c} lists={allLists} memberOf={memberOf.map((m) => m.listId)} />
      <form action={deleteContact.bind(null, c.id)} className="mt-3 border-t border-row pt-3">
        <ConfirmButton className={btnDanger} message={`Delete ${c.name}? Their feedback and history go too.`}>Delete contact</ConfirmButton>
      </form>
    </Card>
  );
}
