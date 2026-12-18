import type { Metadata } from "next";
import { saveCampaign } from "@/actions/campaigns";
import { CampaignForm } from "@/components/campaigns/campaign-form";
import { Crumbs, Empty } from "@/components/ui";
import { DEFAULT_MESSAGE } from "@/lib/campaign-email";
import { campaignOptions } from "@/lib/campaign-options";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaignPage({ searchParams }: PageProps<"/campaigns/new">) {
  const sp = await searchParams;
  const opts = await campaignOptions();
  if (!opts.releases.length) return <><Crumbs items={[["Campaigns", "/campaigns"], ["New campaign"]]} /><Empty title="No release to send">Create a release first.</Empty></>;
  const release = opts.all.find((r) => r.id === sp.release) ?? opts.all[0]!;
  const reminder = sp.reminder === "1";
  const list = typeof sp.list === "string" ? sp.list : "";
  const tag = release.catalogNumber ? ` [${release.catalogNumber}]` : "";
  return (
    <>
      <Crumbs items={[["Campaigns", "/campaigns"], ["New campaign"]]} />
      <div className="max-w-[900px]">
        <CampaignForm
          action={saveCampaign.bind(null, null)}
          releases={opts.releases}
          lists={opts.lists}
          submit="Save and review"
          retarget
          initial={{
            releaseId: release.id,
            name: `${release.title}: ${reminder ? "reminder" : opts.lists.find((l) => l.id === list)?.name ?? "promo"}`,
            audience: reminder ? "not_opened" : "lists",
            subject: `${reminder ? "Reminder: " : ""}New promo: ${release.artist ? `${release.artist} — ` : ""}${release.title}${tag}`,
            previewText: release.description.slice(0, 120),
            message: DEFAULT_MESSAGE,
            lists: list ? [list] : [],
          }}
        />
      </div>
    </>
  );
}
