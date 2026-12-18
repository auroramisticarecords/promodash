import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PromoView } from "@/components/promo/promo-view";
import { db } from "@/lib/db";
import { releases, tracks } from "@/lib/db/schema";

export default async function PreviewPage({ params }: PageProps<"/releases/[id]/preview">) {
  const { id } = await params;
  const [release] = await db.select().from(releases).where(eq(releases.id, id));
  if (!release) notFound();
  const list = await db.select().from(tracks).where(eq(tracks.releaseId, id)).orderBy(tracks.position);
  return (
    <div className="-m-2.5 overflow-hidden rounded-[14px] md:m-0">
      <PromoView release={release} tracks={list} mode={{ kind: "preview", releaseId: id }} />
    </div>
  );
}
