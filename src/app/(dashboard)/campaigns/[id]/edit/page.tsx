import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { saveCampaign } from "@/actions/campaigns";
import { CampaignForm } from "@/components/campaigns/campaign-form";
import { Crumbs } from "@/components/ui";
import { campaignOptions } from "@/lib/campaign-options";
import { db } from "@/lib/db";
import { campaignLists, campaigns } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Edit campaign" };

export default async function EditCampaignPage({ params }: PageProps<"/campaigns/[id]/edit">) {
  const { id } = await params;
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id));
  if (!c) notFound();
  if (c.status !== "draft") redirect(`/campaigns/${id}`);
  const [opts, ls] = await Promise.all([campaignOptions(), db.select().from(campaignLists).where(eq(campaignLists.campaignId, id))]);
  return (
    <>
      <Crumbs items={[["Campaigns", "/campaigns"], [c.name, `/campaigns/${id}`], ["Edit"]]} />
      <div className="max-w-[900px]">
        <CampaignForm action={saveCampaign.bind(null, id)} releases={opts.releases} lists={opts.lists} submit="Save and review" initial={{ ...c, lists: ls.map((l) => l.listId) }} />
      </div>
    </>
  );
}
