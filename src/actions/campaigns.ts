"use server";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audienceOf } from "@/lib/audience";
import { campaignEmail } from "@/lib/campaign-email";
import { db } from "@/lib/db";
import { campaignLists, campaigns, contacts, recipients, releases, tracks } from "@/lib/db/schema";
import { sendBatch, sendEmail } from "@/lib/mailer";
import { requireAdmin } from "@/lib/session";

const input = z.object({
  releaseId: z.string().min(1, "Pick a release"),
  name: z.string().trim().min(1, "Name the campaign").max(160),
  audience: z.enum(["lists", "not_opened"]),
  subject: z.string().trim().min(1, "Write a subject").max(200),
  previewText: z.string().trim().max(200),
  message: z.string().trim().min(1, "Write a message").max(5000),
});

export type CampaignFormState = { error?: string } | undefined;

export async function saveCampaign(id: string | null, _: CampaignFormState, fd: FormData): Promise<CampaignFormState> {
  await requireAdmin();
  const parsed = input.safeParse(Object.fromEntries(["releaseId", "name", "audience", "subject", "previewText", "message"].map((k) => [k, fd.get(k) ?? ""])));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const listIds = fd.getAll("lists").map(String);
  if (parsed.data.audience === "lists" && !listIds.length) return { error: "Pick at least one list" };
  if (id) {
    const [c] = await db.select({ status: campaigns.status }).from(campaigns).where(eq(campaigns.id, id));
    if (c?.status !== "draft") return { error: "This campaign was already sent" };
  }
  const campaignId = db.transaction((tx) => {
    const cid = id ?? crypto.randomUUID();
    if (id) tx.update(campaigns).set(parsed.data).where(eq(campaigns.id, id)).run();
    else tx.insert(campaigns).values({ id: cid, ...parsed.data }).run();
    tx.delete(campaignLists).where(eq(campaignLists.campaignId, cid)).run();
    if (parsed.data.audience === "lists") for (const listId of listIds) tx.insert(campaignLists).values({ campaignId: cid, listId }).run();
    return cid;
  });
  revalidatePath("/campaigns", "layout");
  redirect(`/campaigns/${campaignId}`);
}

async function load(id: string) {
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id));
  if (!c) throw new Error("No such campaign");
  const [release] = await db.select().from(releases).where(eq(releases.id, c.releaseId));
  const ts = await db.select().from(tracks).where(eq(tracks.releaseId, c.releaseId)).orderBy(tracks.position);
  return { c, release: release!, tracks: ts };
}

export type SendState = { error?: string; ok?: string } | undefined;

export async function sendTest(id: string, _: SendState, fd: FormData): Promise<SendState> {
  const { user } = await requireAdmin();
  const to = String(fd.get("to") ?? user.email).trim();
  if (!z.string().email().safeParse(to).success) return { error: "Enter an email address" };
  const { c, release, tracks: ts } = await load(id);
  // A test uses a token that matches no recipient, so the link shows the "not valid" page.
  const mail = campaignEmail({ release, tracks: ts, contactName: user.name, message: c.message, previewText: c.previewText, token: "test" });
  try {
    await sendEmail({ to, subject: `[Test] ${c.subject}`, html: mail.html, text: mail.text }, `test of "${c.subject}" to ${to}`);
  } catch (e) {
    return { error: (e as Error).message };
  }
  return { ok: `Test sent to ${to}` };
}

export async function sendCampaign(id: string, _: SendState): Promise<SendState> {
  await requireAdmin();
  const { c, release, tracks: ts } = await load(id);
  if (c.status !== "draft" && c.status !== "failed") return { error: "This campaign was already sent" };
  if (!ts.length) return { error: "The release has no tracks yet" };
  if (release.status === "closed") return { error: "The promo for this release is closed. Reopen it first." };
  const people = await audienceOf(c);
  if (!people.length) return { error: "Nobody to send to: the audience is empty or everyone already got it" };

  // Claim the campaign first, so a double click can't send twice.
  const claimed = await db
    .update(campaigns)
    .set({ status: "sending", error: null })
    .where(and(eq(campaigns.id, id), inArray(campaigns.status, ["draft", "failed"])))
    .returning({ id: campaigns.id });
  if (!claimed.length) return { error: "This campaign is already being sent" };
  if (release.status === "draft") await db.update(releases).set({ status: "live" }).where(eq(releases.id, release.id));

  // Re-sending after a failure reuses the queued recipients instead of minting new links.
  const queued = await db.select().from(recipients).where(and(eq(recipients.campaignId, id), eq(recipients.status, "queued")));
  const fresh = people.map((p) => ({ id: crypto.randomUUID(), campaignId: id, contactId: p.id, releaseId: release.id, token: randomBytes(18).toString("base64url") }));
  if (fresh.length) await db.insert(recipients).values(fresh);
  const byContact = new Map([...queued, ...fresh].map((r) => [r.contactId, r]));
  const contactsById = new Map(people.map((p) => [p.id, p]));
  if (queued.length) {
    const extra = await db.select({ id: contacts.id, name: contacts.name, email: contacts.email }).from(contacts).where(inArray(contacts.id, queued.map((q) => q.contactId)));
    for (const p of extra) contactsById.set(p.id, p);
  }
  const batch = [...byContact.values()].map((r) => {
    const p = contactsById.get(r.contactId)!;
    const mail = campaignEmail({ release, tracks: ts, contactName: p.name, message: c.message, previewText: c.previewText, token: r.token });
    return {
      recipientId: r.id,
      email: {
        to: p.email,
        subject: c.subject,
        html: mail.html,
        text: mail.text,
        headers: { "List-Unsubscribe": `<${mail.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        tags: [
          { name: "campaign_id", value: id },
          { name: "recipient_id", value: r.id },
        ],
      },
      url: mail.url,
    };
  });

  // 100 per request; each request's recipients are marked sent as soon as it succeeds, so a failure
  // part-way leaves only the unsent ones queued for a retry.
  let done = 0;
  for (let i = 0; i < batch.length; i += 100) {
    const chunk = batch.slice(i, i + 100);
    try {
      const ids = await sendBatch(
        chunk.map((b) => b.email),
        (m) => `${m.to}: ${chunk.find((b) => b.email === m)?.url}`,
      );
      const now = new Date();
      db.transaction((tx) => chunk.forEach((b, k) => tx.update(recipients).set({ status: "sent", sentAt: now, resendEmailId: ids[k] }).where(eq(recipients.id, b.recipientId)).run()));
      done += chunk.length;
    } catch (e) {
      await db.update(campaigns).set({ status: "failed", error: (e as Error).message, sentAt: done ? new Date() : null }).where(eq(campaigns.id, id));
      revalidatePath(`/campaigns/${id}`);
      return { error: `Sending stopped after ${done} of ${batch.length}: ${(e as Error).message}. The rest are still queued; you can try again.` };
    }
  }
  await db.update(campaigns).set({ status: "sent", sentAt: new Date() }).where(eq(campaigns.id, id));
  revalidatePath("/campaigns", "layout");
  revalidatePath(`/releases/${release.id}`);
  return { ok: `Sent to ${batch.length} ${batch.length === 1 ? "person" : "people"}` };
}

export async function deleteCampaign(id: string) {
  await requireAdmin();
  // Only drafts: a sent campaign holds the links people already have.
  await db.delete(campaigns).where(and(eq(campaigns.id, id), inArray(campaigns.status, ["draft", "failed"]), isNull(campaigns.sentAt)));
  revalidatePath("/campaigns", "layout");
  redirect("/campaigns");
}
