import { desc, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { btnPrimary, Card, Cover, Empty, PageTitle, Pill, td, th } from "@/components/ui";
import { db } from "@/lib/db";
import { campaigns, releases } from "@/lib/db/schema";
import { pct, releaseName, when } from "@/lib/format";
import { campaignStatus } from "@/lib/labels";
import { resendConfigured } from "@/lib/mailer";
import { ref } from "@/lib/db/ref";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const rows = await db
    .select({
      c: campaigns,
      r: releases,
      sent: sql<number>`(select count(*) from recipients x where x.campaign_id = ${ref.campaigns} and x.status not in ('queued','failed'))`,
      opened: sql<number>`(select count(*) from recipients x where x.campaign_id = ${ref.campaigns} and x.first_opened_at is not null)`,
      clicked: sql<number>`(select count(*) from recipients x where x.campaign_id = ${ref.campaigns} and x.first_clicked_at is not null)`,
      downloaded: sql<number>`(select count(distinct e.recipient_id) from page_events e join recipients x on x.id = e.recipient_id where x.campaign_id = ${ref.campaigns} and e.type = 'download')`,
    })
    .from(campaigns)
    .innerJoin(releases, eq(releases.id, campaigns.releaseId))
    .orderBy(desc(campaigns.createdAt));
  return (
    <>
      <PageTitle title="Campaigns" sub={`${rows.length} campaigns · ${resendConfigured ? "sent with Resend" : "Resend not connected: emails are printed to the server log"}`}>
        <Link href="/campaigns/new" className={btnPrimary}><Icon name="plus" size={14} />New campaign</Link>
      </PageTitle>
      {rows.length === 0 ? (
        <Empty title="No campaigns yet">A campaign sends a release to one or more lists, each person with their own private link.</Empty>
      ) : (
        <Card className="px-2 py-1.5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead><tr><th className={th}>Campaign</th><th className={th}>Status</th><th className={th}>Sent</th><th className={`${th} text-right!`}>Recipients</th><th className={`${th} text-right!`}>Opened</th><th className={`${th} text-right!`}>Clicked</th><th className={`${th} text-right!`}>Downloaded</th></tr></thead>
              <tbody>
                {rows.map(({ c, r, ...s }) => (
                  <tr key={c.id}>
                    <td className={td}>
                      <Link href={`/campaigns/${c.id}`} className="flex items-center gap-2.5">
                        <Cover releaseId={r.id} hasCover={!!r.coverPath} size={36} className="rounded-md" />
                        <span><span className="block font-medium hover:underline">{c.name}</span><span className="block text-xs text-muted">{releaseName(r)}{c.audience === "not_opened" ? " · reminder" : ""}</span></span>
                      </Link>
                    </td>
                    <td className={td}><Pill tone={campaignStatus[c.status][1]}>{campaignStatus[c.status][0]}</Pill></td>
                    <td className={`${td} text-fg-secondary`}>{when(c.sentAt)}</td>
                    <td className={`${td} tabular text-right`}>{s.sent || "—"}</td>
                    <td className={`${td} tabular text-right`}>{s.sent ? pct(s.opened, s.sent) : "—"}</td>
                    <td className={`${td} tabular text-right`}>{s.sent ? pct(s.clicked, s.sent) : "—"}</td>
                    <td className={`${td} tabular text-right`}>{s.sent ? s.downloaded : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
