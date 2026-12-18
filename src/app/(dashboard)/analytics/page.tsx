import { desc, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Card, Cover, cx, Empty, H2, Kpis, PageTitle, td, th } from "@/components/ui";
import { db } from "@/lib/db";
import { contacts, lists, releases } from "@/lib/db/schema";
import { pct, releaseName } from "@/lib/format";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Analytics" };

const RANGES = { "30d": ["30 days", 30], "12m": ["12 months", 365], all: ["All time", 0] } as const;

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const sp = await searchParams;
  const key = (typeof sp.range === "string" && sp.range in RANGES ? sp.range : "12m") as keyof typeof RANGES;
  const days = RANGES[key][1];
  const since = days ? Date.now() - days * 864e5 : 0;
  // Everything counts by when the email was sent.
  const inRange = sql`r.sent_at >= ${since}`;
  const supDownloads = sql<number>`(select count(distinct e.release_id) from page_events e join recipients r on r.id = e.recipient_id where r.contact_id = ${ref.contacts} and e.type = 'download' and ${inRange})`;
  const supResponses = sql<number>`(select count(*) from feedback f join recipients r on r.id = f.recipient_id where r.contact_id = ${ref.contacts} and ${inRange})`;

  const [[t], perRelease, months, supporters, perList] = await Promise.all([
    db.all<{ campaigns: number; sent: number; delivered: number; opened: number; bounced: number; complained: number; visitors: number; downloaders: number; responses: number; rating: number | null; unsubscribed: number }>(sql`
      select count(distinct r.campaign_id) campaigns, count(*) sent,
        sum(r.delivered_at is not null or r.first_opened_at is not null) delivered, sum(r.first_opened_at is not null) opened,
        sum(r.status = 'bounced') bounced, sum(r.status = 'complained') complained,
        (select count(distinct e.recipient_id) from page_events e join recipients r on r.id = e.recipient_id where e.type = 'view' and ${inRange}) visitors,
        (select count(distinct e.recipient_id) from page_events e join recipients r on r.id = e.recipient_id where e.type = 'download' and ${inRange}) downloaders,
        (select count(*) from feedback f join recipients r on r.id = f.recipient_id where ${inRange}) responses,
        (select round(avg(f.rating), 1) from feedback f join recipients r on r.id = f.recipient_id where ${inRange}) rating,
        (select count(*) from contacts where email_status = 'unsubscribed') unsubscribed
      from recipients r where r.status not in ('queued','failed') and ${inRange}`),
    db
      .select({
        r: releases,
        sent: sql<number>`(select count(*) from recipients r where r.release_id = ${ref.releases} and r.status not in ('queued','failed') and ${inRange})`,
        opened: sql<number>`(select count(*) from recipients r where r.release_id = ${ref.releases} and r.first_opened_at is not null and ${inRange})`,
        visitors: sql<number>`(select count(distinct e.recipient_id) from page_events e join recipients r on r.id = e.recipient_id where e.release_id = ${ref.releases} and e.type = 'view' and ${inRange})`,
        downloaders: sql<number>`(select count(distinct e.recipient_id) from page_events e join recipients r on r.id = e.recipient_id where e.release_id = ${ref.releases} and e.type = 'download' and ${inRange})`,
        rating: sql<number | null>`(select round(avg(f.rating), 1) from feedback f join recipients r on r.id = f.recipient_id where f.release_id = ${ref.releases} and ${inRange})`,
        willPlay: sql<number>`(select coalesce(sum(f.will_play), 0) from feedback f join recipients r on r.id = f.recipient_id where f.release_id = ${ref.releases} and ${inRange})`,
        responses: sql<number>`(select count(*) from feedback f join recipients r on r.id = f.recipient_id where f.release_id = ${ref.releases} and ${inRange})`,
      })
      .from(releases)
      .orderBy(desc(releases.createdAt)),
    db.all<{ m: string; opened: number; downloads: number }>(sql`
      select strftime('%Y-%m', r.sent_at / 1000, 'unixepoch') m, sum(r.first_opened_at is not null) opened,
        sum(exists (select 1 from page_events e where e.recipient_id = r.id and e.type = 'download')) downloads
      from recipients r where r.status not in ('queued','failed') and r.sent_at >= ${Date.now() - 365 * 864e5} group by m order by m`),
    db
      .select({
        c: contacts,
        downloads: supDownloads,
        responses: supResponses,
        rating: sql<number | null>`(select round(avg(f.rating), 1) from feedback f join recipients r on r.id = f.recipient_id where r.contact_id = ${ref.contacts} and ${inRange})`,
      })
      .from(contacts)
      .orderBy(desc(supResponses), desc(supDownloads))
      .limit(6),
    db
      .select({
        name: lists.name,
        sent: sql<number>`(select count(*) from recipients r join list_members m on m.contact_id = r.contact_id where m.list_id = ${ref.lists} and r.status not in ('queued','failed') and ${inRange})`,
        opened: sql<number>`(select count(*) from recipients r join list_members m on m.contact_id = r.contact_id where m.list_id = ${ref.lists} and r.first_opened_at is not null and ${inRange})`,
      })
      .from(lists),
  ]);
  const shownReleases = perRelease.filter((x) => x.sent > 0);
  // Twelve months ending this month, zeros included.
  const now = new Date();
  const year = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
    const m = d.toISOString().slice(0, 7);
    const row = months.find((x) => x.m === m);
    return { label: d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }), opened: row?.opened ?? 0, downloads: row?.downloads ?? 0 };
  });
  const top = Math.max(1, ...year.map((y) => y.opened));
  const lp = perList.filter((l) => l.sent).sort((a, b) => b.opened / b.sent - a.opened / a.sent);

  return (
    <>
      <PageTitle title="Analytics" sub={`All releases · ${RANGES[key][0].toLowerCase()}`}>
        <nav aria-label="Period" className="flex gap-0.5 rounded-[9px] bg-chip p-[3px]">
          {Object.entries(RANGES).map(([k, [l]]) => (
            <Link key={k} href={`/analytics?range=${k}`} className={cx("h-7 rounded-[7px] px-2.5 leading-7 font-medium", k === key ? "bg-panel text-fg" : "text-muted hover:text-fg")}>{l}</Link>
          ))}
        </nav>
      </PageTitle>
      {!t?.sent ? (
        <Empty title="Nothing sent in this period">Numbers appear once campaigns go out.</Empty>
      ) : (
        <>
          <Kpis
            items={[
              ["Campaigns sent", t.campaigns, `${shownReleases.length} releases`],
              ["Emails delivered", t.delivered, `of ${t.sent} sent`],
              ["Open rate", pct(t.opened, t.delivered || t.sent), `${t.opened} opened`],
              ["Promo page visitors", t.visitors, pct(t.visitors, t.delivered || t.sent)],
              ["Downloaded", t.downloaders, pct(t.downloaders, t.delivered || t.sent)],
              ["Avg rating", t.rating ?? "—", `${t.responses} responses`],
            ]}
          />
          <div className="flex flex-wrap gap-2.5">
            <Card className="min-w-0 flex-[3_1_520px]">
              <div className="flex flex-wrap items-center gap-3.5">
                <H2 className="flex-1">Opens and downloads by month</H2>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted"><i className="size-2.5 rounded-[2px] bg-bar" />Opened</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted"><i className="size-2.5 rounded-[2px] bg-accent" />Downloaded</span>
              </div>
              <div className="mt-4 flex h-[190px] gap-1.5 border-b border-line">
                {year.map((y) => (
                  <div key={y.label} className="flex h-full flex-1 items-end justify-center gap-[3px]" title={`${y.label}: ${y.opened} opened, ${y.downloads} downloaded`}>
                    <div className="w-[38%] max-w-4 rounded-t-[3px] bg-bar" style={{ height: `${(y.opened / top) * 100}%` }} />
                    <div className="w-[38%] max-w-4 rounded-t-[3px] bg-accent" style={{ height: `${(y.downloads / top) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1.5">{year.map((y) => <span key={y.label} className="flex-1 text-center text-xs text-muted">{y.label}</span>)}</div>
            </Card>
            <Card className="flex-[1_1_260px]">
              <H2>Deliverability</H2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {([[pct(t.bounced, t.sent), "bounced"], [pct(t.complained, t.sent), "spam reports"], [t.unsubscribed, "unsubscribed"]] as const).map(([v, l]) => (
                  <div key={l} className="rounded-[10px] bg-band px-1 py-3"><div className="text-lg font-semibold">{v}</div><div className="text-xs text-muted">{l}</div></div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-normal text-muted">From Resend events. Bounced and spam-reporting addresses are left out of later campaigns automatically.</p>
            </Card>
          </div>
          <Card>
            <H2>Releases</H2>
            <div className="mt-1.5 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse">
                <thead><tr><th className={th}>Release</th>{["Sent", "Opened", "Visited page", "Downloaded", "Avg rating", "Will play"].map((h) => <th key={h} className={`${th} text-right!`}>{h}</th>)}</tr></thead>
                <tbody>
                  {shownReleases.map(({ r, ...s }) => (
                    <tr key={r.id}>
                      <td className={td}><Link href={`/releases/${r.id}`} className="flex items-center gap-2.5"><Cover releaseId={r.id} hasCover={!!r.coverPath} size={32} className="rounded-md" /><span className="font-medium hover:underline">{releaseName(r)}</span></Link></td>
                      {[s.sent, pct(s.opened, s.sent), pct(s.visitors, s.sent), s.downloaders, s.rating ?? "—", pct(s.willPlay, s.responses)].map((v, i) => <td key={i} className={`${td} tabular text-right`}>{v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="flex flex-wrap gap-2.5">
            <Card className="flex-[1_1_340px]">
              <H2>Top supporters</H2>
              <ul className="mt-1.5">
                {supporters.filter((s) => s.responses || s.downloads).map((s) => (
                  <li key={s.c.id} className="flex items-center gap-2.5 border-b border-row py-2 last:border-0">
                    <Avatar name={s.c.name} />
                    <Link href={`/contacts?id=${s.c.id}`} className="flex-1"><div className="font-medium hover:underline">{s.c.name}</div><div className="text-xs text-muted">{s.downloads} downloads · {s.responses} feedback{s.rating ? ` · avg ${s.rating}` : ""}</div></Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="flex-[1_1_340px]">
              <H2 className="mb-3.5">Open rate by list</H2>
              {lp.length === 0 && <p className="text-muted">No list has been sent to yet.</p>}
              {lp.map((l) => (
                <div key={l.name} className="mb-2.5">
                  <div className="mb-1 flex justify-between text-xs"><span>{l.name}</span><b className="font-semibold">{pct(l.opened, l.sent)}</b></div>
                  <div className="h-2 rounded-full bg-row"><div className="h-2 rounded-full bg-accent" style={{ width: `${(l.opened / l.sent) * 100}%` }} /></div>
                </div>
              ))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
