/**
 * Demo data, only into an empty database: the "Three Years" release with generated audio,
 * contacts, lists, two sent campaigns and their opens, plays, downloads and feedback.
 * Run: bun run seed:demo
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { count, eq } from "drizzle-orm";
import { db } from "../src/lib/db/index.ts";
import { campaignLists, campaigns, contacts, feedback, listMembers, lists, pageEvents, recipients, releases, trackRatings, tracks } from "../src/lib/db/schema.ts";
import { env } from "../src/lib/env.ts";
import { abs, saveBuffer } from "../src/lib/storage.ts";
import { analyzeWav } from "../src/lib/wav.ts";

const [{ n }] = await db.select({ n: count() }).from(releases);
if (n > 0) {
  console.log("The database already has releases; the demo only goes into an empty one.");
  process.exit(0);
}

/** A slow ambient pad: a few detuned sines under a swelling envelope, 24-bit stereo. */
function pad(seconds: number, root: number, seed: number) {
  const rate = 44100;
  const frames = seconds * rate;
  const data = Buffer.alloc(frames * 6);
  const partials = [1, 1.5, 2, 2.997, 4.01].map((m, i) => ({ f: root * m, a: 0.22 / (i + 1), p: seed * (i + 1) }));
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = Math.min(1, t / 4, (seconds - t) / 4) * (0.65 + 0.35 * Math.sin(2 * Math.PI * (0.07 + seed * 0.01) * t + seed));
    let l = 0;
    let r = 0;
    for (const p of partials) {
      l += p.a * Math.sin(2 * Math.PI * p.f * t + p.p);
      r += p.a * Math.sin(2 * Math.PI * p.f * 1.002 * t + p.p * 1.3);
    }
    const noise = (Math.random() * 2 - 1) * 0.015;
    data.writeIntLE(Math.round(Math.max(-1, Math.min(1, (l + noise) * env)) * 0x7fffff), i * 6, 3);
    data.writeIntLE(Math.round(Math.max(-1, Math.min(1, (r + noise) * env)) * 0x7fffff), i * 6 + 3, 3);
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 6, 28);
  head.writeUInt16LE(6, 32);
  head.writeUInt16LE(24, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const day = (iso: string) => new Date(iso);
const hoursAfter = (d: Date, h: number) => new Date(d.getTime() + h * 36e5);

// ── Lists and contacts ──────────────────────────────────────────────────────
const [core, radio, ambient] = await db
  .insert(lists)
  .values([
    { name: "Core DJs", description: "Club and radio DJs who get every release first." },
    { name: "Radio & press", description: "Stations, shows and writers." },
    { name: "Ambient specialists", description: "Selectors for the quieter releases." },
  ])
  .returning();

const people: [string, string, "dj" | "radio" | "press", string, string[], ("bounced" | "unsubscribed")?][] = [
  ["DJ Horizon", "horizon@example.com", "dj", "Portugal", [core!.id]],
  ["Marta K", "marta.k@example.com", "dj", "Spain", [core!.id, ambient!.id]],
  ["Nuno R", "nuno@example.com", "dj", "Portugal", [core!.id]],
  ["Leo Sant", "leo@example.com", "dj", "Brazil", [core!.id]],
  ["Tiago F", "tiago@example.net", "dj", "Portugal", [core!.id], "bounced"],
  ["Kai B", "kai@example.de", "dj", "Germany", [core!.id, ambient!.id]],
  ["Sofia Lume", "sofia@example.com", "dj", "Italy", [core!.id]],
  ["Joana M", "joana@example.com", "dj", "Portugal", [core!.id, ambient!.id]],
  ["Elias V", "elias@example.org", "dj", "France", [core!.id]],
  ["Rádio Alma", "music@example.org", "radio", "Portugal", [radio!.id]],
  ["Night Shift FM", "shows@example.fm", "radio", "UK", [radio!.id]],
  ["Inês N", "ines@example.com", "press", "Portugal", [radio!.id], "unsubscribed"],
  ["Paul D", "paul@example.co.uk", "press", "UK", [radio!.id]],
  ["Ana Ribeiro", "ana@example.com", "dj", "Portugal", [ambient!.id]],
];
const cs = await db
  .insert(contacts)
  .values(people.map(([name, email, type, country]) => ({ name, email, type, country })))
  .returning();
await db.insert(listMembers).values(people.flatMap(([, , , , ls], i) => ls.map((listId) => ({ listId, contactId: cs[i]!.id }))));

// ── The release ─────────────────────────────────────────────────────────────
const [release] = await db
  .insert(releases)
  .values({
    artist: "V/A",
    title: "Three Years",
    catalogNumber: "AMR022B",
    releaseDate: "2026-12-12",
    genre: "Ambient",
    description: "A new collection of ambient explorations, immersive atmospheres and deep textures.",
    promoExpiresOn: "2027-01-09",
    status: "live",
    showFeedbackSummary: false,
  })
  .returning();
const coverPath = `releases/${release!.id}/cover-demo.jpg`;
await saveBuffer(coverPath, readFileSync(new URL("./assets/cover.jpg", import.meta.url)));
await db.update(releases).set({ coverPath }).where(eq(releases.id, release!.id));

const trackDefs: [string, string, string, number, number | null, string | null][] = [
  ["Escola do Picinhas", "Filho do Mimi", "Original Mix", 110, 92, "8A"],
  ["Névoa", "Sereno", "Original Mix", 98, 88, "5A"],
  ["Maré Lenta", "Lua Vaz", "Ambient Version", 82.4, 74, "11B"],
  ["Três Anos", "Aurora Ensemble", "Outro", 73.4, null, "3A"],
];
const ts: (typeof tracks.$inferSelect)[] = [];
for (const [i, [title, artist, version, root, bpm, key]] of trackDefs.entries()) {
  const id = crypto.randomUUID();
  const path = `releases/${release!.id}/tracks/${id}.wav`;
  const wav = pad(20, root, i + 1);
  await saveBuffer(path, wav);
  const info = await analyzeWav(abs(path));
  const [t] = await db
    .insert(tracks)
    .values({ id, releaseId: release!.id, position: i + 1, title, artist, version, bpm, musicalKey: key, filePath: path, fileName: `${title}.wav`, fileSize: wav.length, durationSec: info.durationSec, sampleRate: info.sampleRate, bitDepth: info.bitDepth, peaks: info.peaks })
    .returning();
  ts.push(t!);
}
await db.insert(releases).values({ title: "Untitled release", catalogNumber: "AMR023", status: "draft" });

// ── Two sent campaigns and what people did ──────────────────────────────────
const message = "Hi {first_name},\n\nThree years of Aurora Mística, in four tracks. This is your private promo copy of {release_title}.\n\nListen, tell us what you think, and the WAVs are yours. Your link works until {expiry_date}.\n\nThank you for the support,\nAurora Mística";
const sends = [
  { name: "Three Years: core DJs", list: core!, at: day("2026-12-12T10:00:00Z") },
  { name: "Three Years: radio & press", list: radio!, at: day("2026-12-13T10:00:00Z") },
];
// [hours to open, played tracks, downloaded, feedback: rating, will play, comment, favourite, per-track]
type Story = [number | null, number[], boolean, [number, boolean, string, number, number[]]?];
const stories: Record<string, Story> = {
  "DJ Horizon": [7.6, [0, 1, 2, 3], true, [5, true, "Deep and hypnotic. Perfect for late night sets.", 0, [5, 5, 4, 5]]],
  "Marta K": [1, [0, 1], true, [5, true, "Beautiful textures, great atmosphere.", 1, [5, 5]]],
  "Nuno R": [47, [1], false, [4, false, "Névoa is the one for me. Testing it on Saturday.", 1, [0, 4]]],
  "Leo Sant": [null, [], false],
  "Kai B": [0.4, [0, 2], true, [5, true, "Maré Lenta is gorgeous. Opening my next radio show with it.", 2, [5, 0, 5]]],
  "Sofia Lume": [3, [0], true, [4, true, "Lovely release, the first track works in warm-up sets.", 0, [4]]],
  "Joana M": [26, [], false],
  "Elias V": [null, [], false],
  "Rádio Alma": [5, [0, 1, 2], true, [5, true, "Playlisted for the Sunday night slot.", 0, [5, 4, 4]]],
  "Night Shift FM": [30, [3], false],
  "Paul D": [null, [], false],
};
for (const s of sends) {
  const [c] = await db.insert(campaigns).values({ releaseId: release!.id, name: s.name, subject: "New promo: V/A — Three Years [AMR022B]", previewText: "Four ambient pieces, out 12 December. Your private link inside.", message, status: "sent", sentAt: s.at }).returning();
  await db.insert(campaignLists).values({ campaignId: c!.id, listId: s.list.id });
  for (const [i, p] of people.entries()) {
    if (!p[4].includes(s.list.id) || p[5] === "unsubscribed") continue;
    if (s.list.id === radio!.id && p[4].includes(core!.id)) continue;
    const contact = cs[i]!;
    const story = stories[contact.name] ?? [null, [], false];
    const bounced = p[5] === "bounced";
    const opened = !bounced && story[0] != null ? hoursAfter(s.at, story[0]) : null;
    const visited = opened && (story[1].length || story[2] || story[3]) ? hoursAfter(opened, 0.1) : null;
    const [r] = await db
      .insert(recipients)
      .values({
        campaignId: c!.id,
        contactId: contact.id,
        releaseId: release!.id,
        token: randomBytes(18).toString("base64url"),
        status: bounced ? "bounced" : visited ? "clicked" : opened ? "opened" : "delivered",
        sentAt: s.at,
        deliveredAt: bounced ? null : hoursAfter(s.at, 0.01),
        firstOpenedAt: opened,
        openCount: opened ? 1 + (contact.name.length % 3) : 0,
        firstClickedAt: visited,
        bouncedAt: bounced ? hoursAfter(s.at, 0.02) : null,
        error: bounced ? "Mailbox does not exist" : null,
      })
      .returning();
    if (bounced) await db.update(contacts).set({ emailStatus: "bounced" }).where(eq(contacts.id, contact.id));
    if (!visited) continue;
    await db.insert(pageEvents).values({ recipientId: r!.id, releaseId: release!.id, type: "view", createdAt: visited });
    for (const [k, ti] of story[1].entries()) await db.insert(pageEvents).values({ recipientId: r!.id, releaseId: release!.id, type: "play", trackId: ts[ti]!.id, createdAt: hoursAfter(visited, 0.05 * (k + 1)) });
    const fb = story[3];
    if (fb) {
      const at = hoursAfter(visited, 0.4);
      const [f] = await db.insert(feedback).values({ recipientId: r!.id, releaseId: release!.id, name: contact.name, rating: fb[0], willPlay: fb[1], comment: fb[2], favoriteTrackId: ts[fb[3]]!.id, createdAt: at }).returning();
      const rated = fb[4].map((rating, ti) => ({ feedbackId: f!.id, trackId: ts[ti]!.id, rating })).filter((x) => x.rating);
      if (rated.length) await db.insert(trackRatings).values(rated);
    }
    if (story[2]) for (const t of ts) await db.insert(pageEvents).values({ recipientId: r!.id, releaseId: release!.id, type: "download", trackId: t.id, createdAt: hoursAfter(visited, 0.5) });
  }
}
await db.update(contacts).set({ emailStatus: "unsubscribed" }).where(eq(contacts.email, "ines@example.com"));

const [leo] = await db.select({ token: recipients.token }).from(recipients).innerJoin(contacts, eq(contacts.id, recipients.contactId)).where(eq(contacts.name, "Leo Sant"));
console.log(`Demo data added. A promo link to try (Leo Sant, no feedback yet):\n  ${env.APP_URL}/p/${leo!.token}`);
