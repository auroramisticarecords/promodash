"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import type { CampaignFormState } from "@/actions/campaigns";
import type { CampaignAudience } from "@/lib/db/schema";
import { btnPrimary, Card, H2 } from "../ui";

type Action = (s: CampaignFormState, fd: FormData) => Promise<CampaignFormState>;
type Initial = { releaseId: string; name: string; audience: CampaignAudience; subject: string; previewText: string; message: string; lists: string[] };

const FIELDS = [
  ["{first_name}", "First name"],
  ["{release_title}", "Release title"],
  ["{expiry_date}", "Expiry date"],
] as const;

export function CampaignForm(p: { action: Action; releases: { id: string; label: string; title: string }[]; lists: { id: string; name: string; count: number }[]; initial: Initial; submit: string; retarget?: boolean }) {
  const router = useRouter();
  const [state, run, pending] = useActionState(p.action, undefined);
  const [audience, setAudience] = useState<CampaignAudience>(p.initial.audience);
  const [message, setMessage] = useState(p.initial.message);
  const insert = (field: string) => {
    const el = document.getElementById("message") as HTMLTextAreaElement | null;
    const at = el?.selectionStart ?? message.length;
    setMessage(message.slice(0, at) + field + message.slice(el?.selectionEnd ?? at));
  };
  return (
    <form action={run} className="flex flex-col gap-2.5">
      <Card className="flex flex-col gap-3.5">
        <H2>Release and audience</H2>
        <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
          <label className="field">
            Release
            <select
              className="input"
              name="releaseId"
              defaultValue={p.initial.releaseId}
              required
              // On a new campaign, picking another release reloads the form with its subject and name.
              onChange={p.retarget ? (e) => router.replace(`/campaigns/new?release=${e.target.value}`) : undefined}
            >
              <option value="" disabled>Choose a release</option>
              {p.releases.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          <label className="field">Campaign name <input className="input" name="name" required defaultValue={p.initial.name} placeholder="Three Years: core DJs" /></label>
        </div>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 font-medium text-fg-secondary">Send to</legend>
          <label className="flex items-center gap-2"><input type="radio" name="audience" value="lists" checked={audience === "lists"} onChange={() => setAudience("lists")} className="accent-[var(--accent)]" />People on these lists</label>
          {audience === "lists" && (
            <div className="ml-6 flex flex-wrap gap-x-5 gap-y-2">
              {p.lists.length === 0 && <span className="text-muted">No lists yet: create one in Lists.</span>}
              {p.lists.map((l) => (
                <label key={l.id} className="flex items-center gap-2">
                  <input type="checkbox" name="lists" value={l.id} defaultChecked={p.initial.lists.includes(l.id)} className="accent-[var(--accent)]" />
                  {l.name} <span className="text-muted">({l.count})</span>
                </label>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2"><input type="radio" name="audience" value="not_opened" checked={audience === "not_opened"} onChange={() => setAudience("not_opened")} className="accent-[var(--accent)]" />A reminder to everyone who got this release but hasn&apos;t opened it</label>
          <p className="text-xs text-muted">Bounced, unsubscribed and spam-reporting addresses are always left out, and nobody gets the same campaign twice.</p>
        </fieldset>
      </Card>
      <Card className="flex flex-col gap-3.5">
        <H2>Email</H2>
        <label className="field">Subject<input className="input" name="subject" required defaultValue={p.initial.subject} /></label>
        <label className="field">
          <span>Preview text <span className="font-normal text-muted">The line mail apps show after the subject</span></span>
          <input className="input" name="previewText" defaultValue={p.initial.previewText} />
        </label>
        <div className="field">
          <label htmlFor="message">Message</label>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-normal text-muted">Insert</span>
            {FIELDS.map(([f, label]) => (
              <button key={f} type="button" onClick={() => insert(f)} className="h-[26px] rounded-[7px] border border-line-strong bg-band px-2 text-xs font-normal text-fg-secondary hover:text-fg">{label}</button>
            ))}
          </div>
          <textarea id="message" className="input" name="message" rows={9} required value={message} onChange={(e) => setMessage(e.target.value)} />
          <span className="text-xs font-normal text-muted">The cover, tracklist and a “Listen &amp; download” button with each person&apos;s private link are added below.</span>
        </div>
      </Card>
      <div className="flex items-center justify-end gap-3 pb-2">
        {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
        <button className={btnPrimary} disabled={pending}>{pending ? "Saving…" : p.submit}</button>
      </div>
    </form>
  );
}
