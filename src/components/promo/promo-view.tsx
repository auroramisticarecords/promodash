import { avg, count, desc, eq, sql } from "drizzle-orm";
import { submitFeedback } from "@/actions/promo";
import { db } from "@/lib/db";
import { feedback, type Release, type Track } from "@/lib/db/schema";
import { bytes, day, duration } from "@/lib/format";
import { Icon } from "../icons";
import { ThemeToggle } from "../theme-toggle";
import { Mark } from "../ui";
import { FeedbackForm } from "./feedback-form";
import { Player } from "./player";

type Mode =
  | { kind: "live"; token: string; contactName: string; feedback: Parameters<typeof FeedbackForm>[0]["existing"] }
  | { kind: "preview"; releaseId: string };

function Rule({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="mt-20 flex items-center gap-6">
      <h2 className="text-[15px] font-normal tracking-[0.34em]">{title}</h2>
      <span className="h-px flex-1 bg-p-fg" />
      {aside && <span className="text-sm">{aside}</span>}
    </div>
  );
}

/** The DJ-facing page: the "Gallery" design, light or dark. */
export async function PromoView({ release: r, tracks, mode }: { release: Release; tracks: Track[]; mode: Mode }) {
  const no = (t: Track) => String(t.position).padStart(2, "0");
  const total = tracks.reduce((s, t) => s + t.durationSec, 0);
  const streamUrl = mode.kind === "live" ? `/api/p/${mode.token}/tracks/{id}/stream` : `/api/releases/${mode.releaseId}/tracks/{id}/stream`;
  const unlocked = mode.kind === "live" && (!r.requireFeedback || !!mode.feedback);
  const summary = r.showFeedbackSummary
    ? (await db.select({ n: count(), rating: avg(feedback.rating), willPlay: sql<number>`sum(${feedback.willPlay})` }).from(feedback).where(eq(feedback.releaseId, r.id)))[0]
    : null;
  const quote = summary?.n ? (await db.select({ name: feedback.name, comment: feedback.comment }).from(feedback).where(eq(feedback.releaseId, r.id)).orderBy(desc(feedback.rating), desc(feedback.createdAt)).limit(1))[0] : null;
  const meta = ["NEW RELEASE", r.catalogNumber, r.releaseDate && day(r.releaseDate).toUpperCase()].filter(Boolean).join(" · ");

  return (
    <div className="promo min-h-screen">
      {mode.kind === "preview" && <div className="bg-[#4329a6] px-4 py-2 text-center font-sans text-[13px] text-white">Preview of the promo page. Plays and feedback aren&apos;t recorded.</div>}
      <div className="mx-auto max-w-[1080px] px-6 sm:px-10">
        <div className="flex justify-end pt-5">
          <ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full border border-p-fg text-p-fg" />
        </div>
        <header className="flex flex-col items-center gap-3.5 pt-2 pb-10 text-center">
          <Mark size={54} width={2} />
          <span className="text-[22px] tracking-[0.4em]">AURORA MÍSTICA</span>
          <span className="text-xs font-normal tracking-[0.4em] text-p-muted">
            PROMO POOL{mode.kind === "live" ? ` · PRIVATE COPY FOR ${mode.contactName.toUpperCase()}` : ""}
          </span>
        </header>

        <section className="text-center">
          {r.coverPath ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded artwork from our own route
            <img src={`/api/files/cover/${r.id}`} alt={`${r.title} cover art`} className="mx-auto aspect-square w-full max-w-[560px] object-cover" />
          ) : (
            <div className="mx-auto flex aspect-square w-full max-w-[560px] items-center justify-center bg-p-soft text-p-mark"><Mark size={120} width={1.5} /></div>
          )}
          <div className="mt-11 text-sm font-normal tracking-[0.34em]">{meta}</div>
          {r.artist && <div className="mt-7 text-[30px] tracking-[0.4em]">{r.artist.toUpperCase()}</div>}
          <h1 className="mt-1 text-[clamp(44px,8vw,88px)] leading-none font-light tracking-[0.14em]">{r.title.toUpperCase()}</h1>
          {r.description && <p className="mx-auto mt-7 max-w-[520px] text-xl leading-relaxed italic">{r.description}</p>}
        </section>

        <Rule title="LISTEN" aside={`${tracks.length} tracks · ${Math.round(total / 60)} min`} />
        <Player
          streamUrl={streamUrl}
          playUrl={mode.kind === "live" ? `/api/p/${mode.token}/play` : null}
          tracks={tracks.map((t) => ({ id: t.id, no: no(t), title: t.title, artist: t.artist, version: t.version, durationSec: t.durationSec, peaks: t.peaks }))}
        />

        <Rule title={r.requireFeedback ? "FEEDBACK & DOWNLOAD" : "FEEDBACK"} />
        {r.requireFeedback && !unlocked && <p className="mt-6 font-sans text-[15px] text-p-muted">To download this promo, please share your feedback. Your input helps us improve and grow.</p>}
        <FeedbackForm
          action={submitFeedback.bind(null, mode.kind === "live" ? mode.token : "")}
          tracks={tracks.map((t) => ({ id: t.id, no: no(t), title: t.title }))}
          existing={mode.kind === "live" ? mode.feedback : null}
          defaultName={mode.kind === "live" ? mode.contactName : ""}
          disabled={mode.kind === "preview"}
        />

        {(unlocked || mode.kind === "preview") && (
          <>
            <Rule title="DOWNLOAD" aside="WAV" />
            <ul className="mt-4">
              {tracks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-4 border-b border-p-line py-4">
                  <span className="w-10 text-2xl">{no(t)}</span>
                  <span className="min-w-[200px] flex-1">{t.title} ({t.version}) <span className="text-p-muted">· {t.artist}</span></span>
                  <span className="font-sans text-xs text-p-muted">{duration(t.durationSec)} · {t.bitDepth}-bit · {bytes(t.fileSize)}</span>
                  {mode.kind === "live" ? (
                    <a href={`/api/p/${mode.token}/tracks/${t.id}/download`} className="inline-flex h-10 items-center gap-2 border border-p-fg px-4 text-xs font-normal tracking-[0.2em]" download>
                      <Icon name="download" size={14} />WAV
                    </a>
                  ) : (
                    <span className="text-xs text-p-muted">Download link</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {summary && summary.n > 0 && (
          <>
            <Rule title="FEEDBACK SO FAR" aside={<>Responses: <b className="font-medium">{summary.n}</b></>} />
            <div className="mt-7 flex flex-wrap items-start gap-8">
              <div className="flex-[1_1_200px]"><span className="text-[80px] leading-none">{Number(summary.rating).toFixed(1)}</span><span className="text-3xl"> / 5</span></div>
              <div className="flex-[1_1_200px] border-l border-p-fg pl-8">
                <div className="text-p-muted">Play intention</div>
                <div className="my-1.5 text-[34px]">{Math.round((Number(summary.willPlay) / summary.n) * 100)}%</div>
              </div>
              {quote && <div className="flex-[1_1_240px] border-l border-p-fg pl-8"><p className="text-lg italic">“{quote.comment}”</p><div className="mt-1.5 text-sm text-p-muted">— {quote.name}</div></div>}
            </div>
          </>
        )}

        <footer className="mt-24 flex flex-col items-center gap-4 border-t border-p-fg pt-10 pb-14 text-center">
          <Mark size={44} width={2.5} className="text-p-mark" />
          <div className="text-sm font-normal tracking-[0.3em]">AURORA MÍSTICA RECORDS</div>
          {r.promoExpiresOn && mode.kind === "live" && <div className="font-sans text-xs text-p-muted">This private link works until {day(r.promoExpiresOn)}. Please don&apos;t share it.</div>}
        </footer>
      </div>
    </div>
  );
}

/** Shown when a link is wrong, closed or expired. */
export function PromoMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="promo flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <Mark size={54} width={2} />
      <div className="text-lg tracking-[0.4em]">AURORA MÍSTICA</div>
      <h1 className="mt-6 text-3xl font-light tracking-[0.1em]">{title}</h1>
      <div className="max-w-md font-sans text-[15px] text-p-muted">{children}</div>
    </div>
  );
}
