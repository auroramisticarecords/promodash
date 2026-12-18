import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, btn, btnPrimary, Card, Cover, Crumbs, Empty, H2, Kpis, Pill, Stars, td, th } from "@/components/ui";
import { db } from "@/lib/db";
import { releases } from "@/lib/db/schema";
import { day, duration, pct, releaseName, when } from "@/lib/format";
import { campaignStatus, releaseStatus } from "@/lib/labels";
import { campaignsOf, funnel, latestFeedback, notOpened, trackStats } from "@/lib/stats";

export async function generateMetadata({ params }: PageProps<"/releases/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [r] = await db.select({ title: releases.title }).from(releases).where(eq(releases.id, id));
  return { title: r?.title ?? "Release" };
}

export default async function ReleasePage({ params }: PageProps<"/releases/[id]">) {
  const { id } = await params;
  const [release] = await db.select().from(releases).where(eq(releases.id, id));
  if (!release) notFound();
  const [f, tracks, fb, camps, unopened] = await Promise.all([funnel({ releaseId: id }), trackStats(id), latestFeedback(id), campaignsOf(id), notOpened(id)]);
  const total = tracks.reduce((s, t) => s + t.durationSec, 0);
  const steps: [string, number][] = [
    ["Sent", f.sent],
    ["Opened email", f.opened],
    ["Visited promo page", f.visitors],
    ["Left feedback", f.responses],
    ["Downloaded", f.downloaders],
  ];
  const [label, tone] = releaseStatus[release.status];
  return (
    <>
      <Crumbs items={[["Releases", "/releases"], [release.title]]}>
        <Link href={`/releases/${id}/edit`} className={btn}>Edit release</Link>
        <Link href={`/campaigns/new?release=${id}`} className={btnPrimary}>New campaign</Link>
      </Crumbs>

      <Card className="flex flex-wrap items-center gap-5 p-5">
        <Cover releaseId={id} hasCover={!!release.coverPath} size={104} />
        <div className="min-w-[280px] flex-1">
          <div className="flex items-center gap-2">
            {release.catalogNumber && <span className="text-xs text-muted">{release.catalogNumber}</span>}
            <Pill tone={tone}>{label}</Pill>
          </div>
          <h1 className="mt-1.5 mb-1 text-2xl font-semibold tracking-[-0.02em]">{releaseName(release)}</h1>
          <div className="text-muted">
            {[
              `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"} · ${duration(total)}`,
              release.releaseDate && `Release ${day(release.releaseDate)}`,
              release.promoExpiresOn && `Promo links expire ${day(release.promoExpiresOn)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <Link href={`/releases/${id}/preview`} className="inline-flex h-[34px] items-center rounded-[9px] bg-band px-3 font-medium hover:bg-row">Preview promo page</Link>
      </Card>

      {f.sent === 0 ? (
        <Empty title="Not sent yet">
          When you send this release to a list, opens, page visits, plays, downloads and feedback show up here.{" "}
          <Link href={`/campaigns/new?release=${id}`} className="text-accent-text underline">Create a campaign</Link>
        </Empty>
      ) : (
        <>
          <Kpis
            items={[
              ["Sent", f.sent, `${camps.length} ${camps.length === 1 ? "campaign" : "campaigns"}`],
              ["Opened", pct(f.opened, f.sent), `${f.opened} of ${f.sent}`],
              ["Page views", f.views, `${f.visitors} people`],
              ["Plays", f.plays, `${tracks.length} tracks`],
              ["Downloads", f.downloads, `${f.downloaders} people`],
              ["Avg rating", f.rating ?? "—", f.responses ? `${f.responses} responses · ${pct(f.willPlay, f.responses)} will play` : "No feedback yet"],
            ]}
          />
          <div className="flex flex-wrap gap-2.5">
            <Card className="flex-[1_1_340px]">
              <H2 className="mb-3.5">Engagement funnel</H2>
              <div className="flex flex-col gap-3">
                {steps.map(([l, n]) => (
                  <div key={l}>
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="text-fg-secondary">{l}</span>
                      <span className="tabular text-muted"><b className="font-semibold text-fg">{n}</b> · {pct(n, f.sent)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-row"><div className="h-2 rounded-full bg-accent" style={{ width: pct(n, f.sent) === "—" ? 0 : `${(n / f.sent) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
              {unopened > 0 && (
                <p className="mt-4 rounded-[10px] bg-band p-3 leading-[1.45]">
                  <b className="font-medium">{unopened} {unopened === 1 ? "person hasn't" : "people haven't"} opened yet.</b>{" "}
                  <Link href={`/campaigns/new?release=${id}&reminder=1`} className="text-accent-text underline">Send a reminder</Link>
                </p>
              )}
            </Card>
            <Card className="min-w-0 flex-[2_1_520px]">
              <H2 className="mb-2.5">Feedback by track</H2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse">
                  <thead>
                    <tr><th className={th}>#</th><th className={th}>Track</th><th className={`${th} text-right!`}>Plays</th><th className={`${th} text-right!`}>Downloads</th><th className={`${th} text-right!`}>Rating</th><th className={`${th} text-right!`}>Favourite of</th></tr>
                  </thead>
                  <tbody>
                    {tracks.map((t) => (
                      <tr key={t.id}>
                        <td className={`${td} text-muted`}>{String(t.position).padStart(2, "0")}</td>
                        <td className={td}><div className="font-medium">{t.title} ({t.version})</div><div className="text-xs text-muted">{t.artist}</div></td>
                        <td className={`${td} tabular text-right`}>{t.plays}</td>
                        <td className={`${td} tabular text-right`}>{t.downloads}</td>
                        <td className={`${td} tabular text-right`}>{t.rating == null ? "—" : <><span className="text-star" aria-hidden="true">★</span> {t.rating}</>}</td>
                        <td className={`${td} tabular text-right`}>{t.favourites}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Card className="flex-[3_1_440px]">
              <H2>Latest feedback</H2>
              {fb.length === 0 && <p className="mt-2 text-muted">No feedback yet.</p>}
              {fb.map((r) => (
                <div key={r.id} className="flex gap-3 border-b border-row py-3 last:border-0">
                  <Avatar name={r.name} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="font-semibold">{r.name}</b>
                      {r.name !== r.contactName && <span className="text-xs text-muted">({r.contactName})</span>}
                      <Stars n={r.rating} />
                      <Pill tone={r.willPlay ? "accent" : "chip"}>{r.willPlay ? "Will play" : "Not for now"}</Pill>
                      <span className="ml-auto text-xs text-muted">{when(r.createdAt)}</span>
                    </div>
                    <p className="mt-1 leading-[1.45] text-fg-secondary">{r.comment}</p>
                  </div>
                </div>
              ))}
            </Card>
            <Card className="flex-[2_1_320px]">
              <H2>Campaigns for this release</H2>
              {camps.map((c) => (
                <Link key={c.id} href={`/campaigns/${c.id}`} className="block border-b border-row py-3 last:border-0">
                  <div className="flex justify-between gap-2"><b className="font-medium">{c.name}</b><Pill tone={campaignStatus[c.status][1]}>{campaignStatus[c.status][0]}</Pill></div>
                  <div className="mt-1 text-xs text-muted">{when(c.sentAt)} · {c.sent} sent · {c.opened} opened · {c.downloaded} downloaded</div>
                </Link>
              ))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
