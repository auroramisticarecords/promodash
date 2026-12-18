import { desc, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { btnPrimary, cx, Cover, Empty, PageTitle, Pill } from "@/components/ui";
import { db } from "@/lib/db";
import { releases } from "@/lib/db/schema";
import { day, pct, releaseName } from "@/lib/format";
import { releaseStatus } from "@/lib/labels";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Releases" };


export default async function ReleasesPage({ searchParams }: PageProps<"/releases">) {
  const { status, q } = await searchParams;
  const rows = await db
    .select({
      r: releases,
      tracks: sql<number>`(select count(*) from tracks t where t.release_id = ${ref.releases})`,
      sent: sql<number>`(select count(*) from recipients x where x.release_id = ${ref.releases} and x.status not in ('queued','failed'))`,
      opened: sql<number>`(select count(*) from recipients x where x.release_id = ${ref.releases} and x.first_opened_at is not null)`,
      downloads: sql<number>`(select count(distinct e.recipient_id) from page_events e where e.release_id = ${ref.releases} and e.type = 'download')`,
      rating: sql<number | null>`(select round(avg(f.rating), 1) from feedback f where f.release_id = ${ref.releases})`,
    })
    .from(releases)
    .orderBy(desc(releases.createdAt));
  const counts = { all: rows.length, live: 0, draft: 0, closed: 0 };
  for (const x of rows) counts[x.r.status]++;
  const needle = typeof q === "string" ? q.toLowerCase() : "";
  const shown = rows.filter(
    (x) => (typeof status !== "string" || x.r.status === status) && (!needle || `${x.r.artist} ${x.r.title} ${x.r.catalogNumber}`.toLowerCase().includes(needle)),
  );
  const tab = (key: string, label: string, n: number) => {
    const on = (status ?? "") === key;
    return (
      <Link key={key} href={key ? `/releases?status=${key}` : "/releases"} className={cx("h-7 rounded-[7px] px-2.5 leading-7 font-medium", on ? "bg-panel text-fg" : "text-muted hover:text-fg")}>
        {label} {n}
      </Link>
    );
  };
  return (
    <>
      <PageTitle title="Releases" sub={`${counts.all} releases · ${counts.live} promo live`}>
        <Link href="/releases/new" className={btnPrimary}><Icon name="plus" size={14} />New release</Link>
      </PageTitle>
      <div className="flex flex-wrap items-center gap-2.5 px-1.5">
        <form className="relative w-[300px] max-w-full">
          <Icon name="search" size={14} className="absolute top-[11px] left-[11px] text-muted" />
          <input name="q" defaultValue={needle} aria-label="Search releases" placeholder="Search title, artist or catalog no." className="input pl-8!" />
          {typeof status === "string" && <input type="hidden" name="status" value={status} />}
        </form>
        <nav aria-label="Status" className="flex gap-0.5 rounded-[9px] bg-chip p-[3px]">
          {tab("", "All", counts.all)}
          {tab("live", "Live", counts.live)}
          {tab("draft", "Drafts", counts.draft)}
          {tab("closed", "Closed", counts.closed)}
        </nav>
      </div>
      {shown.length === 0 ? (
        <Empty title={rows.length ? "No releases match" : "No releases yet"}>
          {rows.length ? "Try another search." : <>Create a release, upload its WAVs, then send it to your contacts. <Link href="/releases/new" className="text-accent-text underline">New release</Link></>}
        </Empty>
      ) : (
        <section className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
          {shown.map(({ r, ...s }) => (
            <Link key={r.id} href={r.status === "draft" ? `/releases/${r.id}/edit` : `/releases/${r.id}`} className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-panel p-4 hover:border-line-strong">
              <div className="flex items-center gap-3.5">
                <Cover releaseId={r.id} hasCover={!!r.coverPath} size={72} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{releaseName(r)}</div>
                  <div className="mt-0.5 text-xs text-muted">{[r.catalogNumber, r.releaseDate ? day(r.releaseDate) : "No date yet"].filter(Boolean).join(" · ")}</div>
                  <div className="mt-2"><Pill tone={releaseStatus[r.status][1]}>{releaseStatus[r.status][0]}</Pill></div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 border-t border-row pt-3">
                {s.sent ? (
                  ([["Sent", s.sent], ["Opened", pct(s.opened, s.sent)], ["Downloads", s.downloads], ["Rating", s.rating ?? "—"]] as const).map(([l, v]) => (
                    <div key={l}><div className="tabular text-[15px] font-semibold">{v}</div><div className="text-xs text-muted">{l}</div></div>
                  ))
                ) : (
                  <div className="col-span-4 text-xs text-muted">Not sent yet · {s.tracks} {s.tracks === 1 ? "track" : "tracks"} uploaded</div>
                )}
              </div>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
