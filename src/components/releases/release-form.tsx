"use client";
import { useActionState } from "react";
import type { FormState } from "@/actions/releases";
import type { Release } from "@/lib/db/schema";
import { btnPrimary, Card, H2 } from "../ui";

type Action = (state: FormState, fd: FormData) => Promise<FormState>;

/** Details and promo settings of a release; used by "New release" and "Edit". */
export function ReleaseForm({ action, release, submitLabel }: { action: Action; release?: Release; submitLabel: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  const r = release;
  return (
    <form action={run} className="flex flex-col gap-2.5">
      <Card>
        <H2>Release details</H2>
        <div className="mt-3.5 grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <label className="field">Artist<input className="input" name="artist" defaultValue={r?.artist ?? ""} placeholder="V/A" /></label>
          <label className="field">Title<input className="input" name="title" required defaultValue={r?.title ?? ""} /></label>
          <label className="field">Catalog number<input className="input" name="catalogNumber" defaultValue={r?.catalogNumber ?? ""} placeholder="AMR023" /></label>
          <label className="field">Release date<input className="input" type="date" name="releaseDate" defaultValue={r?.releaseDate ?? ""} /></label>
          <label className="field">Genre<input className="input" name="genre" defaultValue={r?.genre ?? ""} placeholder="Ambient" /></label>
          <label className="field">Label<input className="input" name="label" defaultValue={r?.label ?? "Aurora Mística Records"} /></label>
        </div>
        <label className="field mt-3.5">
          <span>Description <span className="font-normal text-muted">Shown on the promo page and in the email</span></span>
          <textarea className="input" name="description" rows={3} defaultValue={r?.description ?? ""} />
        </label>
      </Card>
      <Card className="flex flex-col gap-4">
        <H2>Promo settings</H2>
        <label className="field max-w-[240px]">Promo links expire on<input className="input" type="date" name="promoExpiresOn" defaultValue={r?.promoExpiresOn ?? ""} /></label>
        <Check name="requireFeedback" defaultChecked={r?.requireFeedback ?? true} label="Require feedback to download" sub="DJs rate and comment before the files unlock" />
        <Check name="showFeedbackSummary" defaultChecked={r?.showFeedbackSummary ?? false} label="Show a feedback summary on the promo page" sub="Average rating and the latest quote" />
      </Card>
      <div className="flex items-center justify-end gap-3 px-0.5">
        {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
        {state?.ok && !pending && <p role="status" className="text-ok-fg">Saved</p>}
        <button className={btnPrimary} disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
      </div>
    </form>
  );
}

function Check({ name, label, sub, defaultChecked }: { name: string; label: string; sub: string; defaultChecked: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--accent)]" />
      <span>
        <span className="font-medium">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{sub}</span>
      </span>
    </label>
  );
}
