import type { CampaignStatus, ContactType, EmailStatus, RecipientStatus, ReleaseStatus } from "./db/schema.ts";

type Tone = "ok" | "warn" | "danger" | "info" | "accent" | "chip";

export const releaseStatus: Record<ReleaseStatus, [string, Tone]> = {
  live: ["Promo live", "ok"],
  draft: ["Draft", "chip"],
  closed: ["Promo closed", "chip"],
};
export const campaignStatus: Record<CampaignStatus, [string, Tone]> = {
  draft: ["Draft", "chip"],
  sending: ["Sending", "info"],
  sent: ["Sent", "ok"],
  failed: ["Failed", "danger"],
};
export const recipientStatus: Record<RecipientStatus, [string, Tone]> = {
  queued: ["Queued", "chip"],
  sent: ["Sent", "chip"],
  delivered: ["Delivered", "chip"],
  opened: ["Opened", "info"],
  clicked: ["Clicked", "accent"],
  bounced: ["Bounced", "danger"],
  complained: ["Marked as spam", "danger"],
  failed: ["Failed", "danger"],
};
export const emailStatus: Record<EmailStatus, [string, Tone]> = {
  active: ["Active", "ok"],
  bounced: ["Bounced", "danger"],
  complained: ["Marked as spam", "danger"],
  unsubscribed: ["Unsubscribed", "warn"],
};
export const contactType: Record<ContactType, string> = { dj: "DJ", radio: "Radio", press: "Press", other: "Other" };
