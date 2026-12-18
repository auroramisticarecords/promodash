"use client";
import { useActionState } from "react";
import type { ContactFormState } from "@/actions/contacts";
import { btnPrimary } from "../ui";

type Action = (s: ContactFormState, fd: FormData) => Promise<ContactFormState>;

export function ListForm({ action, name = "", description = "", submit }: { action: Action; name?: string; description?: string; submit: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="flex flex-col gap-3">
      <label className="field">Name<input className="input" name="name" required defaultValue={name} placeholder="Core DJs" /></label>
      <label className="field">Description<input className="input" name="description" defaultValue={description} placeholder="Who's on it and why" /></label>
      <div className="flex items-center justify-end gap-3">
        {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
        {state?.ok && !pending && <p role="status" className="text-ok-fg">Saved</p>}
        <button className={btnPrimary} disabled={pending}>{submit}</button>
      </div>
    </form>
  );
}
