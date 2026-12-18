"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deleteTrack, moveTrack, updateTrack } from "@/actions/releases";
import type { Track } from "@/lib/db/schema";
import { bytes, duration } from "@/lib/format";
import { Icon } from "../icons";
import { Card, H2, Pill, Waveform } from "../ui";

type Upload = { name: string; loaded: number; total: number; error?: string };

/** Upload WAVs (streamed, with progress) and edit each track's details. */
export function TracksEditor({ releaseId, tracks }: { releaseId: string; tracks: Track[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [over, setOver] = useState(false);

  function uploadOne(file: File, i: number) {
    return new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `/api/releases/${releaseId}/tracks`);
      xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      xhr.setRequestHeader("Content-Type", "audio/wav");
      xhr.upload.onprogress = (e) => setUploads((u) => u.map((x, k) => (k === i ? { ...x, loaded: e.loaded, total: e.total } : x)));
      xhr.onload = () => {
        if (xhr.status >= 400) setUploads((u) => u.map((x, k) => (k === i ? { ...x, error: xhr.responseText || "Upload failed" } : x)));
        else setUploads((u) => u.map((x, k) => (k === i ? { ...x, loaded: x.total } : x)));
        resolve();
      };
      xhr.onerror = () => {
        setUploads((u) => u.map((x, k) => (k === i ? { ...x, error: "Connection lost" } : x)));
        resolve();
      };
      xhr.send(file);
    });
  }

  async function add(files: FileList | File[]) {
    const wavs = [...files].filter((f) => /\.wav$/i.test(f.name));
    if (!wavs.length) return;
    const start = uploads.length;
    setUploads((u) => [...u, ...wavs.map((f) => ({ name: f.name, loaded: 0, total: f.size }))]);
    // One at a time keeps the track order the same as the file order.
    for (const [k, f] of wavs.entries()) {
      await uploadOne(f, start + k);
      router.refresh();
    }
    setUploads((u) => u.filter((x) => x.error));
  }

  const total = tracks.reduce((s, t) => s + t.durationSec, 0);
  return (
    <Card>
      <div className="flex items-baseline gap-2.5">
        <H2 className="flex-1">Tracks</H2>
        <span className="text-xs text-muted">{tracks.length} tracks · {duration(total)}</span>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={`mt-3.5 flex flex-wrap items-center justify-center gap-3.5 rounded-xl border-[1.5px] border-dashed p-5 text-center ${over ? "border-accent bg-accent-soft" : "border-input-line bg-band"}`}
      >
        <span className="inline-flex size-10 items-center justify-center rounded-[10px] bg-panel text-accent-text"><Icon name="upload" /></span>
        <div>
          <div className="font-medium">
            Drop WAV files here or{" "}
            <button type="button" className="text-accent-text underline" onClick={() => input.current?.click()}>browse</button>
          </div>
          <div className="mt-0.5 text-xs text-muted">16, 24 or 32-bit WAV, up to 600 MB each. Length and waveform are read automatically.</div>
        </div>
        <input ref={input} type="file" accept=".wav,audio/wav,audio/x-wav" multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
      </div>
      <div className="mt-1.5">
        {tracks.map((t, i) => <TrackRow key={t.id} t={t} first={i === 0} last={i === tracks.length - 1} releaseId={releaseId} />)}
        {uploads.map((u, i) => (
          <div key={`u${i}`} className="flex flex-wrap items-center gap-3.5 border-b border-row py-3">
            <span className="flex-1 truncate">{u.name}</span>
            {u.error ? (
              <Pill tone="danger">{u.error}</Pill>
            ) : (
              <>
                <div className="h-1.5 w-48 rounded-full bg-row"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${(u.loaded / u.total) * 100}%` }} /></div>
                <Pill tone="info">{u.loaded >= u.total ? "Reading waveform…" : `Uploading ${Math.round((u.loaded / u.total) * 100)}%`}</Pill>
              </>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

function TrackRow({ t, releaseId, first, last }: { t: Track; releaseId: string; first: boolean; last: boolean }) {
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<string | null>(null);
  const save = (fd: FormData) =>
    start(async () => {
      const r = await updateTrack(t.id, fd);
      setSaved(r.error ?? "Saved");
    });
  return (
    <form action={save} onChange={() => setSaved(null)} className="flex flex-wrap items-center gap-3 border-b border-row py-3">
      <div className="flex flex-col">
        <button type="button" aria-label={`Move ${t.title} up`} disabled={first || pending} onClick={() => start(() => moveTrack(releaseId, t.id, -1))} className="px-1 text-muted hover:text-fg disabled:opacity-30">▲</button>
        <button type="button" aria-label={`Move ${t.title} down`} disabled={last || pending} onClick={() => start(() => moveTrack(releaseId, t.id, 1))} className="px-1 text-muted hover:text-fg disabled:opacity-30">▼</button>
      </div>
      <span className="tabular w-5 text-muted">{String(t.position).padStart(2, "0")}</span>
      <div className="grid min-w-[300px] flex-[2_1_300px] grid-cols-3 gap-2">
        <input aria-label="Title" name="title" defaultValue={t.title} className="input" required />
        <input aria-label="Artist" name="artist" defaultValue={t.artist} placeholder="Artist" className="input" />
        <input aria-label="Version" name="version" defaultValue={t.version} placeholder="Original Mix" className="input" />
      </div>
      <div className="grid w-[120px] grid-cols-2 gap-2">
        <input aria-label="BPM" name="bpm" defaultValue={t.bpm ?? ""} placeholder="BPM" inputMode="numeric" className="input px-2!" />
        <input aria-label="Key" name="musicalKey" defaultValue={t.musicalKey ?? ""} placeholder="Key" className="input px-2!" />
      </div>
      <div className="min-w-[160px] flex-[1_1_180px]">
        <Waveform peaks={t.peaks} />
        <div className="mt-1 text-xs text-muted">{duration(t.durationSec)} · {t.bitDepth}-bit / {(t.sampleRate ?? 0) / 1000} kHz · {bytes(t.fileSize)}</div>
      </div>
      <audio controls preload="none" src={`/api/releases/${releaseId}/tracks/${t.id}/stream`} className="h-8 w-[200px]" />
      <div className="flex items-center gap-1.5">
        <button className="h-[30px] rounded-lg border border-line-strong px-2.5 font-medium hover:bg-band" disabled={pending}>Save</button>
        <button type="button" aria-label={`Delete ${t.title}`} disabled={pending} onClick={() => confirmDelete(t, start)} className="inline-flex size-[30px] items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger-fg"><Icon name="trash" size={15} /></button>
        {saved && <span role="status" className="text-xs text-muted">{saved}</span>}
      </div>
    </form>
  );
}

function confirmDelete(t: Track, start: (fn: () => Promise<void>) => void) {
  // A native confirm keeps a destructive action deliberate without a modal component.
  if (window.confirm(`Delete "${t.title}" and its WAV file?`)) start(() => deleteTrack(t.id));
}
