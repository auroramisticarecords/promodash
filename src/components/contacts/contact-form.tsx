"use client";
import { useActionState } from "react";
import type { ContactFormState } from "@/actions/contacts";
import type { Contact, List } from "@/lib/db/schema";
import { btnPrimary } from "../ui";

type Action = (s: ContactFormState, fd: FormData) => Promise<ContactFormState>;

export function ContactForm({ action, contact, lists, memberOf }: { action: Action; contact?: Contact; lists: List[]; memberOf: string[] }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="flex flex-col gap-3" key={contact?.id ?? "new"}>
      <label className="field">Name<input className="input" name="name" required defaultValue={contact?.name} /></label>
      <label className="field">Email<input className="input" name="email" type="email" required defaultValue={contact?.email} /></label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="field">
          Type
          <select className="input" name="type" defaultValue={contact?.type ?? "dj"}>
            <option value="dj">DJ</option>
            <option value="radio">Radio</option>
            <option value="press">Press</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="field">Country<input className="input" name="country" defaultValue={contact?.country} placeholder="Portugal" /></label>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 font-medium text-fg-secondary">Lists</legend>
        {lists.length === 0 && <span className="text-xs text-muted">No lists yet.</span>}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {lists.map((l) => (
            <label key={l.id} className="flex items-center gap-2">
              <input type="checkbox" name="lists" value={l.id} defaultChecked={memberOf.includes(l.id)} className="accent-[var(--accent)]" />
              {l.name}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">Links<input className="input" name="links" defaultValue={contact?.links} placeholder="SoundCloud, Instagram…" /></label>
      <label className="field">Notes<textarea className="input" name="notes" rows={2} defaultValue={contact?.notes} /></label>
      <div className="flex items-center justify-end gap-3">
        {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
        {state?.ok && !pending && <p role="status" className="text-ok-fg">Saved</p>}
        <button className={btnPrimary} disabled={pending}>{contact ? "Save contact" : "Add contact"}</button>
      </div>
    </form>
  );
}
