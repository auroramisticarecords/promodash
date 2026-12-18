import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => integer(name, { mode: "timestamp_ms" });
const createdAt = () =>
  ts("created_at")
    .notNull()
    .$defaultFn(() => new Date());
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date());
const bool = (name: string) => integer(name, { mode: "boolean" });

// ─── Better Auth ────────────────────────────────────────────────────────────

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: bool("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: ts("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: ts("access_token_expires_at"),
  refreshTokenExpiresAt: ts("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ─── Releases ───────────────────────────────────────────────────────────────

export type ReleaseStatus = "draft" | "live" | "closed";

export const releases = sqliteTable("releases", {
  id: id(),
  artist: text("artist").notNull().default(""),
  title: text("title").notNull(),
  catalogNumber: text("catalog_number").notNull().default(""),
  /** ISO date, YYYY-MM-DD. */
  releaseDate: text("release_date"),
  genre: text("genre").notNull().default(""),
  label: text("label").notNull().default("Aurora Mística Records"),
  description: text("description").notNull().default(""),
  /** Path under STORAGE_DIR. */
  coverPath: text("cover_path"),
  /** ISO date after which promo links stop working. */
  promoExpiresOn: text("promo_expires_on"),
  requireFeedback: bool("require_feedback").notNull().default(true),
  showFeedbackSummary: bool("show_feedback_summary").notNull().default(false),
  status: text("status").$type<ReleaseStatus>().notNull().default("draft"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const tracks = sqliteTable(
  "tracks",
  {
    id: id(),
    releaseId: text("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    artist: text("artist").notNull().default(""),
    version: text("version").notNull().default("Original Mix"),
    filePath: text("file_path").notNull(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    durationSec: real("duration_sec").notNull().default(0),
    sampleRate: integer("sample_rate"),
    bitDepth: integer("bit_depth"),
    bpm: integer("bpm"),
    musicalKey: text("musical_key"),
    /** JSON array of 0..1 peak heights, for drawing the waveform. */
    peaks: text("peaks", { mode: "json" }).$type<number[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index("tracks_release_idx").on(t.releaseId, t.position)],
);

// ─── Contacts and lists ─────────────────────────────────────────────────────

export type ContactType = "dj" | "radio" | "press" | "other";
export type EmailStatus = "active" | "bounced" | "complained" | "unsubscribed";

export const contacts = sqliteTable("contacts", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  type: text("type").$type<ContactType>().notNull().default("dj"),
  country: text("country").notNull().default(""),
  notes: text("notes").notNull().default(""),
  links: text("links").notNull().default(""),
  emailStatus: text("email_status").$type<EmailStatus>().notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const lists = sqliteTable("lists", {
  id: id(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
});

export const listMembers = sqliteTable(
  "list_members",
  {
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    addedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.listId, t.contactId] }), index("list_members_contact_idx").on(t.contactId)],
);

// ─── Campaigns ──────────────────────────────────────────────────────────────

export type CampaignStatus = "draft" | "sending" | "sent" | "failed";
/** "lists": everyone on the chosen lists. "not_opened": a reminder to those who got the release but haven't opened it. */
export type CampaignAudience = "lists" | "not_opened";

export const campaigns = sqliteTable("campaigns", {
  id: id(),
  releaseId: text("release_id")
    .notNull()
    .references(() => releases.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  previewText: text("preview_text").notNull().default(""),
  /** Plain text with {first_name}, {release_title} and {expiry_date} fields. */
  message: text("message").notNull().default(""),
  audience: text("audience").$type<CampaignAudience>().notNull().default("lists"),
  status: text("status").$type<CampaignStatus>().notNull().default("draft"),
  sentAt: ts("sent_at"),
  error: text("error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const campaignLists = sqliteTable(
  "campaign_lists",
  {
    campaignId: text("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.listId] })],
);

/** How far an email got, as Resend reports it. Bounced and complained end the line. */
export type RecipientStatus = "queued" | "sent" | "delivered" | "opened" | "clicked" | "bounced" | "complained" | "failed";

/** One email to one contact: holds the private promo-link token. */
export const recipients = sqliteTable(
  "recipients",
  {
    id: id(),
    campaignId: text("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    releaseId: text("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    resendEmailId: text("resend_email_id"),
    status: text("status").$type<RecipientStatus>().notNull().default("queued"),
    sentAt: ts("sent_at"),
    deliveredAt: ts("delivered_at"),
    firstOpenedAt: ts("first_opened_at"),
    openCount: integer("open_count").notNull().default(0),
    firstClickedAt: ts("first_clicked_at"),
    bouncedAt: ts("bounced_at"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("recipients_campaign_contact_idx").on(t.campaignId, t.contactId),
    index("recipients_release_idx").on(t.releaseId),
    index("recipients_resend_idx").on(t.resendEmailId),
  ],
);

/** Raw Resend webhook events, kept for the record and to ignore retries. */
export const emailEvents = sqliteTable(
  "email_events",
  {
    id: id(),
    /** svix-id header: the same event delivered twice has the same id. */
    deliveryId: text("delivery_id").notNull().unique(),
    recipientId: text("recipient_id").references(() => recipients.id, { onDelete: "set null" }),
    resendEmailId: text("resend_email_id"),
    type: text("type").notNull(),
    occurredAt: ts("occurred_at").notNull(),
    payload: text("payload", { mode: "json" }).notNull(),
  },
  (t) => [index("email_events_recipient_idx").on(t.recipientId)],
);

// ─── Promo page activity ────────────────────────────────────────────────────

export type PageEventType = "view" | "play" | "download";

export const pageEvents = sqliteTable(
  "page_events",
  {
    id: id(),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => recipients.id, { onDelete: "cascade" }),
    releaseId: text("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    trackId: text("track_id").references(() => tracks.id, { onDelete: "set null" }),
    type: text("type").$type<PageEventType>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("page_events_release_idx").on(t.releaseId, t.type), index("page_events_recipient_idx").on(t.recipientId)],
);

export const feedback = sqliteTable(
  "feedback",
  {
    id: id(),
    recipientId: text("recipient_id")
      .notNull()
      .unique()
      .references(() => recipients.id, { onDelete: "cascade" }),
    releaseId: text("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    willPlay: bool("will_play").notNull().default(false),
    favoriteTrackId: text("favorite_track_id").references(() => tracks.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("feedback_release_idx").on(t.releaseId)],
);

export const trackRatings = sqliteTable(
  "track_ratings",
  {
    feedbackId: text("feedback_id")
      .notNull()
      .references(() => feedback.id, { onDelete: "cascade" }),
    trackId: text("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
  },
  (t) => [primaryKey({ columns: [t.feedbackId, t.trackId] })],
);

export type Release = typeof releases.$inferSelect;
export type Track = typeof tracks.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type List = typeof lists.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Recipient = typeof recipients.$inferSelect;
