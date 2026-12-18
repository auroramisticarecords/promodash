import { eq, sql } from "drizzle-orm";
import { Webhook, WebhookVerificationError } from "svix";
import { db } from "@/lib/db";
import { contacts, emailEvents, recipients } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { forwardStatus } from "@/lib/recipient-status";

type Payload = {
  type: string;
  created_at: string;
  data: { email_id?: string; created_at?: string; tags?: Record<string, string> | { name: string; value: string }[]; bounce?: { message?: string; type?: string }; failed?: { reason?: string } };
};

function tag(p: Payload, name: string) {
  const t = p.data.tags;
  if (!t) return undefined;
  return Array.isArray(t) ? t.find((x) => x.name === name)?.value : t[name];
}

/** Resend → email events (svix-signed). Point a webhook in Resend at {APP_URL}/api/webhooks/resend. */
export async function POST(req: Request) {
  if (!env.RESEND_WEBHOOK_SECRET) return new Response("Webhook secret not configured", { status: 503 });
  const body = await req.text();
  const headers = { "svix-id": req.headers.get("svix-id") ?? "", "svix-timestamp": req.headers.get("svix-timestamp") ?? "", "svix-signature": req.headers.get("svix-signature") ?? "" };
  let p: Payload;
  try {
    new Webhook(env.RESEND_WEBHOOK_SECRET).verify(body, headers);
    p = JSON.parse(body) as Payload;
  } catch (e) {
    if (e instanceof WebhookVerificationError) return new Response("Bad signature", { status: 401 });
    throw e;
  }
  if (!p.type?.startsWith("email.")) return new Response("ignored");

  const emailId = p.data.email_id ?? null;
  let [r] = emailId ? await db.select().from(recipients).where(eq(recipients.resendEmailId, emailId)) : [];
  // The batch response may not have been stored yet when the first event lands: fall back to our tag.
  const tagged = tag(p, "recipient_id");
  if (!r && tagged) [r] = await db.select().from(recipients).where(eq(recipients.id, tagged));
  const at = new Date(p.created_at || p.data.created_at || Date.now());

  const inserted = await db
    .insert(emailEvents)
    .values({ deliveryId: headers["svix-id"], recipientId: r?.id ?? null, resendEmailId: emailId, type: p.type, occurredAt: at, payload: p })
    .onConflictDoNothing()
    .returning({ id: emailEvents.id });
  // Already handled this delivery (Resend retries), or it isn't one of our campaign emails.
  if (!inserted.length || !r) return new Response("ok");

  const set = (values: Parameters<ReturnType<typeof db.update<typeof recipients>>["set"]>[0]) => db.update(recipients).set(values).where(eq(recipients.id, r.id));
  switch (p.type) {
    case "email.sent":
      await set({ resendEmailId: r.resendEmailId ?? emailId, status: forwardStatus("sent") });
      break;
    case "email.delivered":
      await set({ deliveredAt: sql`coalesce(${recipients.deliveredAt}, ${at.getTime()})`, status: forwardStatus("delivered") });
      break;
    case "email.opened":
      await set({ firstOpenedAt: sql`coalesce(${recipients.firstOpenedAt}, ${at.getTime()})`, openCount: sql`${recipients.openCount} + 1`, status: forwardStatus("opened") });
      break;
    case "email.clicked":
      // A click means it was opened, even when the tracking image was blocked.
      await set({ firstOpenedAt: sql`coalesce(${recipients.firstOpenedAt}, ${at.getTime()})`, firstClickedAt: sql`coalesce(${recipients.firstClickedAt}, ${at.getTime()})`, status: forwardStatus("clicked") });
      break;
    case "email.bounced": {
      const permanent = !p.data.bounce?.type || /permanent/i.test(p.data.bounce.type);
      await set({ status: "bounced", bouncedAt: at, error: p.data.bounce?.message ?? "Bounced" });
      // Only a hard bounce stops future emails; a full mailbox may work next time.
      if (permanent) await db.update(contacts).set({ emailStatus: "bounced" }).where(eq(contacts.id, r.contactId));
      break;
    }
    case "email.complained":
      await set({ status: "complained" });
      await db.update(contacts).set({ emailStatus: "complained" }).where(eq(contacts.id, r.contactId));
      break;
    case "email.failed":
    case "email.suppressed":
      await set({ status: "failed", error: p.data.failed?.reason ?? p.type });
      break;
  }
  return new Response("ok");
}
