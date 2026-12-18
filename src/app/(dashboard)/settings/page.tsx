import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { Card, H2, PageTitle, Pill } from "@/components/ui";
import { TestEmailForm } from "@/components/test-email-form";
import { db } from "@/lib/db";
import { emailEvents } from "@/lib/db/schema";
import { adminEmails, env } from "@/lib/env";
import { when } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const EVENTS = ["email.sent", "email.delivered", "email.delivery_delayed", "email.opened", "email.clicked", "email.bounced", "email.complained", "email.failed"];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-row py-2.5 last:border-0">
      <span className="w-40 text-muted">{label}</span>
      <span className="min-w-0 flex-1 break-all">{children}</span>
    </div>
  );
}

export default async function SettingsPage() {
  const { user } = await requireAdmin();
  const recent = await db.select().from(emailEvents).orderBy(desc(emailEvents.occurredAt)).limit(8);
  const webhookUrl = `${env.APP_URL}/api/webhooks/resend`;
  const mono = "font-mono text-xs";
  return (
    <>
      <PageTitle title="Settings" sub="Email is sent and tracked through Resend. These values come from the server's environment (.env)." />
      <div className="flex flex-wrap items-start gap-2.5">
        <div className="flex min-w-0 flex-[3_1_560px] flex-col gap-2.5">
          <Card>
            <div className="flex items-center gap-2.5"><H2 className="flex-1">Resend connection</H2>{env.RESEND_API_KEY ? <Pill tone="ok">Connected</Pill> : <Pill tone="warn">Not connected</Pill>}</div>
            <div className="mt-2">
              <Row label="API key">{env.RESEND_API_KEY ? <span className={mono}>re_••••••••{env.RESEND_API_KEY.slice(-4)}</span> : <span className="text-muted">Set RESEND_API_KEY. Until then, emails are printed to the server log.</span>}</Row>
              <Row label="From"><span className={mono}>{env.EMAIL_FROM}</span></Row>
              <Row label="Reply-to"><span className={mono}>{env.EMAIL_REPLY_TO ?? "—"}</span></Row>
              <Row label="Footer address">{env.LABEL_ADDRESS}</Row>
            </div>
            <p className="mt-3 text-xs leading-normal text-muted">
              The From address must be on a domain you verified in Resend (Domains → Add domain, then add its DNS records). Use an API key with sending access only.
            </p>
          </Card>
          <Card>
            <div className="flex items-center gap-2.5"><H2 className="flex-1">Webhook for tracking</H2>{env.RESEND_WEBHOOK_SECRET ? (recent.length ? <Pill tone="ok">Receiving</Pill> : <Pill tone="info">Waiting for the first event</Pill>) : <Pill tone="warn">Not set up</Pill>}</div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 leading-normal">
              <li>In Resend, go to Webhooks → Add endpoint, with this URL: <code className={`${mono} rounded bg-band px-1.5 py-0.5`}>{webhookUrl}</code></li>
              <li>Choose these events: {EVENTS.map((e) => <code key={e} className={`${mono} mr-1 rounded bg-band px-1 py-0.5`}>{e}</code>)}</li>
              <li>Copy its signing secret into <code className={mono}>RESEND_WEBHOOK_SECRET</code> and restart the app.</li>
              <li>Turn on open and click tracking for your domain in Resend (Domains → your domain → Configuration).</li>
            </ol>
            <h3 className="mt-4 mb-1 text-[13px] font-semibold">Latest events</h3>
            {recent.length === 0 && <p className="text-muted">None received yet.</p>}
            {recent.map((e) => (
              <div key={e.id} className="flex justify-between gap-3 border-b border-row py-1.5 last:border-0">
                <code className={mono}>{e.type}</code>
                <span className="text-xs text-muted">{e.recipientId ? "matched" : "not one of ours"} · {when(e.occurredAt)}</span>
              </div>
            ))}
          </Card>
        </div>
        <div className="flex min-w-[280px] flex-[2_1_320px] flex-col gap-2.5">
          <Card className="flex flex-col gap-2.5">
            <H2>Send a test</H2>
            <TestEmailForm defaultTo={user.email} />
            <p className="text-xs text-muted">Campaigns go out through Resend&apos;s batch endpoint, 100 emails per request, each tagged with its campaign and recipient.</p>
          </Card>
          <Card>
            <H2>Who can sign in</H2>
            <p className="mt-1 text-xs text-muted">ADMIN_EMAILS. Sign-in is by emailed code.</p>
            <ul className="mt-2">{[...adminEmails].map((e) => <li key={e} className="py-1">{e}</li>)}</ul>
          </Card>
        </div>
      </div>
    </>
  );
}
