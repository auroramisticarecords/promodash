"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import type { FeedbackState } from "@/actions/promo";

type Action = (s: FeedbackState, fd: FormData) => Promise<FeedbackState>;
type Existing = { name: string; rating: number; comment: string; willPlay: boolean; favoriteTrackId: string | null; trackRatings: Record<string, number> } | null;

const label = "text-xs font-normal tracking-[0.24em]";

function StarInput({ name, value, onChange, size, legend }: { name: string; value: number; onChange: (n: number) => void; size: number; legend: string }) {
  return (
    <div role="radiogroup" aria-label={legend} className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className="cursor-pointer px-0.5" style={{ fontSize: size }}>
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" />
          <span aria-hidden="true" className={`rounded-sm peer-focus-visible:outline-2 ${n <= value ? "text-p-fg" : "text-p-track"}`}>★</span>
          <span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span>
        </label>
      ))}
    </div>
  );
}

export function FeedbackForm({ action, tracks, existing, defaultName, disabled }: { action: Action; tracks: { id: string; no: string; title: string }[]; existing: Existing; defaultName: string; disabled?: boolean }) {
  const router = useRouter();
  const [state, run, pending] = useActionState(action, undefined);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [perTrack, setPerTrack] = useState<Record<string, number>>(existing?.trackRatings ?? {});
  const [fav, setFav] = useState(existing?.favoriteTrackId ?? "");
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form action={run} className="mt-9 grid gap-x-12 gap-y-9 sm:grid-cols-2">
      <label className={`${label} flex flex-col gap-2`}>NAME / ARTIST NAME<input name="name" required defaultValue={existing?.name ?? defaultName} className="promo-input tracking-normal" /></label>
      <fieldset>
        <legend className={`${label} mb-2`}>YOUR RATING</legend>
        <StarInput name="rating" value={rating} onChange={setRating} size={32} legend="Your rating of the release" />
      </fieldset>
      <fieldset className="sm:col-span-2">
        <legend className={`${label} mb-2.5`}>RATE EACH TRACK <span className="tracking-normal text-p-muted">(optional)</span></legend>
        <div className="grid gap-x-12 gap-y-1 sm:grid-cols-2">
          {tracks.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-3 border-b border-p-line py-1.5">
              <span className="truncate">{t.no} {t.title}</span>
              <StarInput name={`track_${t.id}`} value={perTrack[t.id] ?? 0} onChange={(n) => setPerTrack({ ...perTrack, [t.id]: n })} size={20} legend={`Rating for ${t.title}`} />
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={`${label} mb-2.5`}>FAVOURITE TRACK</legend>
        <div className="flex flex-wrap gap-2">
          {tracks.map((t) => (
            <label key={t.id} className={`flex h-10 cursor-pointer items-center border border-p-fg px-3.5 text-sm has-focus-visible:outline-2 ${fav === t.id ? "bg-p-fg text-p-bg" : ""}`}>
              <input type="radio" name="favoriteTrackId" value={t.id} checked={fav === t.id} onChange={() => setFav(t.id)} className="sr-only" />
              {t.no} {t.title}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={`${label} mb-2.5`}>WILL YOU PLAY IT?</legend>
        <label className="flex items-center gap-3 text-lg"><input type="checkbox" name="willPlay" defaultChecked={existing?.willPlay ?? false} className="size-5 accent-[var(--p-fg)]" />I intend to play this release</label>
      </fieldset>
      <label className={`${label} flex flex-col gap-2 sm:col-span-2`}>COMMENTS<textarea name="comment" rows={3} required defaultValue={existing?.comment} placeholder="What stood out, where you'd play it…" className="promo-input resize-y tracking-normal" /></label>
      <div className="flex flex-wrap items-center justify-between gap-5 sm:col-span-2">
        <span role={state?.error ? "alert" : "status"} className={`font-sans text-[15px] ${state?.error ? "text-[#c0392b]" : "text-p-muted"}`}>
          {state?.error ?? (state?.ok ? "Thank you. Your downloads are below." : disabled ? "Preview: the form is switched off." : "")}
        </span>
        <button disabled={pending || disabled} className="h-14 bg-p-fg px-9 text-[13px] font-normal tracking-[0.3em] text-p-bg disabled:opacity-50">
          {pending ? "SENDING…" : existing ? "UPDATE FEEDBACK" : "SUBMIT & DOWNLOAD"}
        </button>
      </div>
    </form>
  );
}
