import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCampaign, sendCampaign, sendTest } from "@/actions/campaigns";
import { SendNow, SendTest } from "@/components/campaigns/send-panel";
import { ConfirmButton } from "@/components/confirm-button";
import { Avatar, btn, btnDanger, Card, Cover, Crumbs, cx, H2, Kpis, Pill, td, th } from "@/components/ui";
import { audienceOf } from "@/lib/audience";
import { campaignEmail } from "@/lib/campaign-email";
import { db } from "@/lib/db";
import { campaignLists, campaigns, contacts, emailEvents, feedback, lists, recipients, releases, tracks, type Campaign, type Release } from "@/lib/db/schema";
import { pct, releaseName, when } from "@/lib/format";
import { campaignStatus, recipientStatus } from "@/lib/labels";
import { resendConfigured } from "@/lib/mailer";
import { getSession } from "@/lib/session";
import { funnel } from "@/lib/stats";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({ params, searchParams }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id));
  if (!c) notFound();
  const [release] = await db.select().from(releases).where(eq(releases.id, c.releaseId));
  const [label, tone] = campaignStatus[c.status];
  return (
    <>
      <Crumbs items={[["Campaigns", "/campaigns"], [c.name]]} />
      <Card className="flex flex-wrap items-center gap-3.5">
        <Cover releaseId={release!.id} hasCover={!!release!.coverPath} size={56} />
        <div className="min-w-[280px] flex-1">
          <div className="flex items-center gap-2"><h1 className="text-lg font-semibold">{c.name}</h1><Pill tone={tone}>{label}</Pill></div>
          <div className="mt-0.5 text-xs text-muted">
            <Link href={`/releases/${release!.id}`} className="hover:underline">{releaseName(release!)}</Link> · Subject: {c.subject}
            {c.sentAt && ` · Sent ${when(c.sentAt)}`}
          </div>
        </div>
      </Card>
      {c.status === "draft" || (c.status === "failed" && !c.sentAt) ? <Review c={c} release={release!} /> : <Results c={c} filter={String((await searchParams).f ?? "all")} />}
    </>
  );
}

async function Review({ c, release }: { c: Campaign; release: Release }) {
  const [people, ts, chosen, session] = await Promise.all([
    audienceOf(c),
    db.select().from(tracks).where(eq(tracks.releaseId, release.id)).orderBy(tracks.position),
    db.select({ name: lists.name }).from(campaignLists).innerJoin(lists, eq(lists.id, campaignLists.listId)).where(eq(campaignLists.campaignId, c.id)),
    getSession(),
  ]);
  const sample = people[0]?.name ?? session?.user.name ?? "DJ";
  const mail = campaignEmail({ release, tracks: ts, contactName: sample, message: c.message, previewText: c.previewText, token: "preview" });
  const problems = [!ts.length && "The release has no tracks yet.", !release.coverPath && "The release has no artwork yet.", release.status === "closed" && "The promo for this release is closed."].filter(Boolean) as string[];
  return (
    <div className="flex flex-wrap items-start gap-2.5">
      <Card className="min-w-0 flex-[3_1_520px] p-0">
        <div className="border-b border-line px-4 py-3 text-xs leading-relaxed text-muted">
          <b className="text-sm font-semibold text-fg">{c.subject}</b><br />
          To {sample} · {c.previewText}
        </div>
        <iframe title="Email preview" srcDoc={mail.html} sandbox="" className="block h-[900px] w-full bg-white" />
      </Card>
      <div className="flex min-w-[280px] flex-[1_1_320px] flex-col gap-2.5">
        <Card className="flex flex-col gap-3">
          <H2>Review and send</H2>
          {c.error && <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-danger-fg">Last attempt failed: {c.error}</p>}
          <div>
            <div className="text-[26px] font-semibold">{people.length}</div>
            <div className="text-muted">
              {c.audience === "not_opened" ? "people who got this release and haven't opened it" : `active contacts on ${chosen.map((l) => l.name).join(", ") || "no list"}`}
            </div>
          </div>
          {problems.map((p) => <p key={p} className="rounded-lg bg-warn-bg px-3 py-2 text-warn-fg">{p}</p>)}
          {!resendConfigured && <p className="rounded-lg bg-info-bg px-3 py-2 text-info-fg">Resend isn&apos;t connected, so emails and their links are printed to the server log instead of sent.</p>}
          {release.status === "draft" && <p className="text-xs text-muted">Sending opens the promo for this release.</p>}
          <SendNow action={sendCampaign.bind(null, c.id)} count={problems.length ? 0 : people.length} />
          <div className="flex gap-2">
            <Link href={`/campaigns/${c.id}/edit`} className={`${btn} flex-1`}>Edit</Link>
            <form action={deleteCampaign.bind(null, c.id)} className="flex-1"><ConfirmButton className={`${btnDanger} w-full`} message="Delete this draft?">Delete</ConfirmButton></form>
          </div>
        </Card>
        <Card className="flex flex-col gap-2.5">
          <H2>Send a test</H2>
          <p className="text-xs text-muted">Goes to one address with “[Test]” in the subject. Its link doesn&apos;t open a real promo page.</p>
          <SendTest action={sendTest.bind(null, c.id)} defaultTo={session?.user.email ?? ""} />
        </Card>
        {people.length > 0 && (
          <Card>
            <H2>Recipients</H2>
            <ul className="mt-2 max-h-[300px] overflow-y-auto">
              {people.slice(0, 200).map((p) => <li key={p.id} className="flex items-center gap-2 py-1"><Avatar name={p.name} size={22} /><span className="flex-1 truncate">{p.name}</span><span className="truncate text-xs text-muted">{p.email}</span></li>)}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

const FILTERS = {
  all: ["All", sql`1`],
  opened: ["Opened", sql`${recipients.firstOpenedAt} is not null`],
  not_opened: ["Not opened", sql`${recipients.firstOpenedAt} is null and ${recipients.status} not in ('bounced','complained','failed','queued')`],
  clicked: ["Clicked", sql`${recipients.firstClickedAt} is not null`],
  downloaded: ["Downloaded", sql`exists (select 1 from page_events e where e.recipient_id = ${ref.recipients} and e.type = 'download')`],
  bounced: ["Bounced or spam", sql`${recipients.status} in ('bounced','complained')`],
  queued: ["Not sent", sql`${recipients.status} in ('queued','failed')`],
} as const;

async function Results({ c, filter }: { c: Campaign; filter: string }) {
  const key = (filter in FILTERS ? filter : "all") as keyof typeof FILTERS;
  const [f, events, counts, rows, opens] = await Promise.all([
    funnel({ campaignId: c.id }),
    db.select({ type: emailEvents.type, n: count() }).from(emailEvents).innerJoin(recipients, eq(recipients.id, emailEvents.recipientId)).where(eq(recipients.campaignId, c.id)).groupBy(emailEvents.type),
    Promise.all(Object.entries(FILTERS).map(async ([k, [, cond]]) => [k, (await db.select({ n: count() }).from(recipients).where(and(eq(recipients.campaignId, c.id), cond)))[0]!.n] as const)),
    db
      .select({
        r: recipients,
        name: contacts.name,
        email: contacts.email,
        visited: sql<number>`exists (select 1 from page_events e where e.recipient_id = ${ref.recipients} and e.type = 'view')`,
        plays: sql<number>`(select count(*) from page_events e where e.recipient_id = ${ref.recipients} and e.type = 'play')`,
        downloaded: sql<number>`exists (select 1 from page_events e where e.recipient_id = ${ref.recipients} and e.type = 'download')`,
        rating: feedback.rating,
      })
      .from(recipients)
      .innerJoin(contacts, eq(contacts.id, recipients.contactId))
      .leftJoin(feedback, eq(feedback.recipientId, recipients.id))
      .where(and(eq(recipients.campaignId, c.id), FILTERS[key][1]))
      .orderBy(asc(contacts.name))
      .limit(500),
    db.select({ at: recipients.firstOpenedAt }).from(recipients).where(and(eq(recipients.campaignId, c.id), sql`${recipients.firstOpenedAt} is not null`)),
  ]);
  // Opens after sending: every 2 hours on the first day, then by day for a week.
  const start = c.sentAt?.getTime() ?? 0;
  const buckets = [...Array.from({ length: 12 }, (_, i) => ({ label: `${i * 2}h`, from: i * 2, to: i * 2 + 2 })), ...Array.from({ length: 6 }, (_, i) => ({ label: `D${i + 2}`, from: 24 * (i + 1), to: 24 * (i + 2) }))];
  const hist = buckets.map((b) => opens.filter((o) => { const h = (o.at!.getTime() - start) / 36e5; return h >= b.from && h < b.to; }).length);
  const top = Math.max(1, ...hist);
  const n = Object.fromEntries(counts) as Record<keyof typeof FILTERS, number>;
  const notOpened = n.not_opened;
  return (
    <>
      {c.status === "failed" && <p role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-danger-fg">Sending stopped: {c.error}. {n.queued} still queued. <Link href={`/campaigns/${c.id}?f=queued`} className="underline">See who</Link></p>}
      <Kpis
        min={140}
        items={[
          ["Delivered", f.delivered, f.bounced ? `${f.bounced} bounced` : `of ${f.sent} sent`],
          ["Opened", pct(f.opened, f.delivered || f.sent), `${f.opened} people`],
          ["Clicked link", f.clicked, pct(f.clicked, f.delivered || f.sent)],
          ["Downloaded", f.downloaders, pct(f.downloaders, f.delivered || f.sent)],
          ["Feedback", f.responses, f.rating ? `avg ${f.rating}` : "—"],
          ["Spam reports", f.complained, "from Resend"],
        ]}
      />
      <div className="flex flex-wrap gap-2.5">
        <Card className="flex-[2_1_380px]">
          <div className="flex items-baseline"><H2 className="flex-1">Opens after sending</H2><span className="text-xs text-muted">first day by 2 hours, then by day</span></div>
          <div className="mt-3.5 flex h-[150px] items-end gap-1.5 border-b border-line">
            {hist.map((v, i) => <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`${buckets[i]!.label}: ${v}`}><div className="rounded-t-[3px] bg-accent" style={{ height: `${(v / top) * 100}%` }} /></div>)}
          </div>
          <div className="mt-1.5 flex gap-1.5">{buckets.map((b) => <span key={b.label} className="flex-1 text-center text-[10px] text-muted">{b.label}</span>)}</div>
        </Card>
        <Card className="flex-[1_1_240px]">
          <H2>Resend events</H2>
          <div className="mt-1.5">
            {["email.sent", "email.delivered", "email.opened", "email.clicked", "email.bounced", "email.complained", "email.delivery_delayed"].map((t) => (
              <div key={t} className="flex justify-between border-b border-row py-1.5 last:border-0">
                <code className="text-xs text-fg-secondary">{t}</code>
                <span className="tabular font-medium">{events.find((e) => e.type === t)?.n ?? 0}</span>
              </div>
            ))}
          </div>
          {!resendConfigured && <p className="mt-2 text-xs text-muted">Resend isn&apos;t connected, so no events arrive.</p>}
        </Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <H2 className="mr-2">Recipients</H2>
          <nav aria-label="Filter recipients" className="flex flex-wrap gap-0.5">
            {Object.entries(FILTERS).map(([k, [l]]) =>
              k === "queued" && !n.queued ? null : (
                <Link key={k} href={`/campaigns/${c.id}?f=${k}`} className={cx("h-[30px] rounded-[7px] px-2.5 leading-[30px] font-medium whitespace-nowrap", k === key ? "bg-accent-soft text-accent-text" : "text-muted hover:text-fg")}>
                  {l} {n[k as keyof typeof FILTERS]}
                </Link>
              ),
            )}
          </nav>
          {notOpened > 0 && <Link href={`/campaigns/new?release=${c.releaseId}&reminder=1`} className={`${btn} ml-auto h-[30px]`}>Remind the {notOpened} who haven&apos;t opened</Link>}
        </div>
        <div className="mt-1.5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead><tr><th className={th}>Contact</th><th className={th}>Email</th><th className={th}>First opened</th><th className={`${th} text-right!`}>Opens</th><th className={th}>On the promo page</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.r.id}>
                  <td className={td}><Link href={`/contacts?id=${x.r.contactId}`} className="flex items-center gap-2.5"><Avatar name={x.name} /><span><span className="block font-medium hover:underline">{x.name}</span><span className="block text-xs text-muted">{x.email}</span></span></Link></td>
                  <td className={td}><Pill tone={recipientStatus[x.r.status][1]}>{recipientStatus[x.r.status][0]}</Pill>{x.r.error && <div className="mt-1 max-w-[260px] truncate text-xs text-muted" title={x.r.error}>{x.r.error}</div>}</td>
                  <td className={`${td} text-fg-secondary`}>{when(x.r.firstOpenedAt)}</td>
                  <td className={`${td} tabular text-right`}>{x.r.openCount}</td>
                  <td className={`${td} text-fg-secondary`}>
                    {[x.downloaded ? "Downloaded" : x.rating ? "Feedback" : x.plays ? `Played ${x.plays}×` : x.visited ? "Visited" : null, x.rating ? `★${x.rating}` : null].filter(Boolean).join(" · ") || <span className="text-muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-4 text-muted">Nobody here.</p>}
        </div>
      </Card>
    </>
  );
}
