"use client";
import { useEffect, useRef, useState } from "react";
import { duration } from "@/lib/format";
import { Icon } from "../icons";

export type PlayerTrack = { id: string; no: string; title: string; artist: string; version: string; durationSec: number; peaks: number[] };

/** Tracklist with one shared <audio>: play/pause per track, click the waveform to seek. */
export function Player({ tracks, streamUrl, playUrl }: { tracks: PlayerTrack[]; streamUrl: string; playUrl: string | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const reported = useRef(new Set<string>());

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onTime = () => setTime(a.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => {
      // Carry on to the next track, like a record.
      const i = tracks.findIndex((t) => t.id === current);
      if (i >= 0 && i < tracks.length - 1) start(tracks[i + 1]!.id, 0);
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnd);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("ended", onEnd);
    };
  });

  function start(id: string, at: number) {
    const a = audio.current!;
    if (current !== id) {
      a.src = streamUrl.replace("{id}", id);
      setCurrent(id);
      setTime(at);
    }
    a.currentTime = at;
    void a.play();
    if (playUrl && !reported.current.has(id)) {
      reported.current.add(id);
      void fetch(playUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackId: id }) });
    }
  }

  const toggle = (id: string) => (current === id && playing ? audio.current!.pause() : start(id, current === id ? audio.current!.currentTime : 0));
  const seek = (t: PlayerTrack, e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    start(t.id, ((e.clientX - box.left) / box.width) * t.durationSec);
  };

  return (
    <section aria-label="Tracklist">
      <audio ref={audio} preload="none" />
      {tracks.map((t) => {
        const on = current === t.id;
        const progress = on && t.durationSec ? time / t.durationSec : 0;
        return (
          <div key={t.id} className="flex flex-wrap items-center gap-x-7 gap-y-3 border-b border-p-line py-6">
            <span className="w-[52px] text-[34px]">{t.no}</span>
            <div className="min-w-[240px] flex-[1_1_280px]">
              <div className="text-xl font-normal">{t.title} <span className="text-p-muted">({t.version})</span></div>
              <div className="mt-0.5 text-sm tracking-[0.08em] text-p-muted">{t.artist}</div>
              <div className="mt-3.5 flex items-center gap-3.5">
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`Seek in ${t.title}`}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(t.durationSec)}
                  aria-valuenow={Math.round(on ? time : 0)}
                  onClick={(e) => seek(t, e)}
                  onKeyDown={(e) => {
                    if (!on) return;
                    if (e.key === "ArrowRight") start(t.id, Math.min(t.durationSec, time + 10));
                    if (e.key === "ArrowLeft") start(t.id, Math.max(0, time - 10));
                  }}
                  className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-[2px]"
                >
                  {bars(t.peaks).map((v, i, all) => (
                    <span key={i} className="min-w-px flex-1 rounded-[1px]" style={{ height: `${Math.max(6, v * 100)}%`, background: i / all.length < progress ? "var(--p-fg)" : "var(--p-track)" }} />
                  ))}
                </div>
                <span className="tabular w-[92px] text-right font-sans text-[13px] text-p-muted">{on ? `${duration(time)} / ` : ""}{duration(t.durationSec)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggle(t.id)}
              aria-label={`${on && playing ? "Pause" : "Play"} ${t.title}`}
              className={`inline-flex size-16 shrink-0 items-center justify-center rounded-full border border-p-fg ${on && playing ? "bg-p-fg text-p-bg" : "text-p-fg"}`}
            >
              <Icon name={on && playing ? "pause" : "play"} size={16} />
            </button>
          </div>
        );
      })}
    </section>
  );
}

function bars(peaks: number[]) {
  const n = 90;
  if (!peaks.length) return Array.from({ length: n }, () => 0.2);
  const step = peaks.length / n;
  return Array.from({ length: n }, (_, i) => Math.max(...peaks.slice(Math.floor(i * step), Math.max(Math.floor((i + 1) * step), Math.floor(i * step) + 1))));
}
