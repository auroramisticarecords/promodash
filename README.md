# Aurora Mística Promo

Send promo copies of Aurora Mística releases to DJs, and see who listened, downloaded and what they thought.

- **Releases**: details, artwork and WAV uploads (streamed to disk; length, format and waveform read automatically). Promo settings: link expiry, feedback required to download, feedback summary on the page.
- **Contacts and lists**: add people one by one or import a CSV (`name,email,type,country,lists,notes`, lists separated by `|`). Each contact shows every email, visit, play, download and piece of feedback.
- **Campaigns**: send a release to lists, or a reminder to everyone who got it but hasn't opened it. Each person gets their own private link. Sent through Resend, 100 per request, each email tagged with its campaign and recipient.
- **Tracking**: Resend webhooks (delivered, opened, clicked, bounced, spam reports) plus the promo page itself (visits, plays, downloads, feedback). Hard bounces, spam reports and unsubscribes are left out of later campaigns.
- **Promo page** (`/p/<token>`): the Gallery design, light or dark. Listen, rate the release and each track, pick a favourite, then download the WAVs.
- **Analytics** per release, per campaign and across the label.

Stack: Next.js 16 (App Router), Better Auth (emailed sign-in codes, allowlist), Drizzle with SQLite (better-sqlite3), Resend, Tailwind 4. The dashboard uses Overlay's design tokens.

## Running it

Needs Node 22+ (Node 24+ runs the TypeScript scripts directly) and Bun or npm.

```sh
bun install
cp .env.example .env      # set BETTER_AUTH_SECRET and ADMIN_EMAILS
bun run db:migrate
bun run seed:demo         # optional: the "Three Years" release with demo listeners
bun run dev               # http://localhost:3300
```

Without `RESEND_API_KEY`, sign-in codes and campaign emails (with each person's promo link) are printed to the server log.

After changing `src/lib/db/schema.ts`: `bun run db:generate`, then `bun run db:migrate`. `bun run typecheck` checks types.

## Connecting Resend

1. Verify your domain in Resend and set `EMAIL_FROM` to an address on it.
2. Create an API key with sending access and set `RESEND_API_KEY`.
3. Add a webhook pointing at `$APP_URL/api/webhooks/resend` with the `email.*` events, and set `RESEND_WEBHOOK_SECRET` to its signing secret.
4. Turn on open and click tracking for the domain.

Settings in the dashboard shows what's connected and the latest webhook events.

## Where things live

| Path | What |
| --- | --- |
| `src/lib/db/schema.ts` | Tables: auth, releases, tracks, contacts, lists, campaigns, recipients (one private token each), email and page events, feedback |
| `src/actions/` | Server actions: releases, contacts and lists, campaigns (sending), promo feedback |
| `src/app/api/` | Uploads, audio streaming with range requests, downloads, Resend webhook, one-click unsubscribe |
| `src/lib/stats.ts` | The numbers behind the analytics |
| `src/lib/campaign-email.ts` | The campaign email (table layout for mail apps) |
| `data/` | The SQLite database and uploaded files (`DATABASE_PATH`, `STORAGE_DIR`); back this folder up |
| `design/` | The reference images of the original promo page |

## Deploying

`next build` makes a standalone server (`output: "standalone"`). Run one instance with a persistent volume for `data/`, and set `APP_URL`, `BETTER_AUTH_SECRET`, `ADMIN_EMAILS` and the Resend variables; production refuses to start without them.
