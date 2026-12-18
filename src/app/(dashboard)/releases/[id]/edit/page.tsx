import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteRelease, setReleaseStatus, updateRelease } from "@/actions/releases";
import { ConfirmButton } from "@/components/confirm-button";
import { CoverUpload } from "@/components/releases/cover-upload";
import { ReleaseForm } from "@/components/releases/release-form";
import { TracksEditor } from "@/components/releases/tracks-editor";
import { btn, btnDanger, btnPrimary, Card, Crumbs, H2 } from "@/components/ui";
import { db } from "@/lib/db";
import { releases, tracks } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Edit release" };

export default async function EditReleasePage({ params }: PageProps<"/releases/[id]/edit">) {
  const { id } = await params;
  const [release] = await db.select().from(releases).where(eq(releases.id, id));
  if (!release) notFound();
  const list = await db.select().from(tracks).where(eq(tracks.releaseId, id)).orderBy(tracks.position);
  const ready = list.length > 0 && !!release.coverPath;
  return (
    <>
      <Crumbs items={[["Releases", "/releases"], [release.title, release.status === "draft" ? undefined : `/releases/${id}`], ["Edit"]]}>
        <Link href={`/releases/${id}/preview`} className={btn}>Preview promo page</Link>
        {release.status === "draft" ? (
          <form action={setReleaseStatus.bind(null, id, "live")}>
            <button className={btnPrimary} disabled={!ready} title={ready ? undefined : "Add artwork and at least one track first"}>Open promo</button>
          </form>
        ) : (
          <Link href={`/campaigns/new?release=${id}`} className={btnPrimary}>Send to contacts</Link>
        )}
      </Crumbs>
      <div className="flex flex-wrap items-start gap-2.5">
        <div className="flex max-w-[380px] min-w-[280px] flex-[1_1_300px] flex-col gap-2.5">
          <CoverUpload releaseId={id} hasCover={!!release.coverPath} />
          <Card className="flex flex-col gap-3">
            <H2>Status</H2>
            <p className="text-muted">
              {release.status === "draft" && "Draft: promo links don't work yet."}
              {release.status === "live" && "Promo live: links in sent emails work until they expire."}
              {release.status === "closed" && "Promo closed: links show a closed page."}
            </p>
            <div className="flex flex-wrap gap-2">
              {release.status === "live" && <form action={setReleaseStatus.bind(null, id, "closed")}><button className={btn}>Close promo</button></form>}
              {release.status === "closed" && <form action={setReleaseStatus.bind(null, id, "live")}><button className={btn}>Reopen promo</button></form>}
              <form action={deleteRelease.bind(null, id)}><ConfirmButton className={btnDanger} message="Delete this release, its tracks and all its feedback? This can't be undone.">Delete release</ConfirmButton></form>
            </div>
          </Card>
        </div>
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-2.5">
          <ReleaseForm action={updateRelease.bind(null, id)} release={release} submitLabel="Save details" />
          <TracksEditor releaseId={id} tracks={list} />
        </div>
      </div>
    </>
  );
}
