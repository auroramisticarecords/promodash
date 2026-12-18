"use client";
import { useActionState } from "react";
import type { SendState } from "@/actions/campaigns";
import { btn, btnPrimary } from "../ui";

type Action = (s: SendState, fd: FormData) => Promise<SendState>;

export function SendTest({ action, defaultTo }: { action: Action; defaultTo: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input className="input" name="to" type="email" aria-label="Send a test to" defaultValue={defaultTo} />
        <button className={`${btn} h-9 shrink-0`} disabled={pending}>{pending ? "Sending…" : "Send test"}</button>
      </div>
      {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
      {state?.ok && <p role="status" className="text-ok-fg">{state.ok}</p>}
    </form>
  );
}

export function SendNow({ action, count }: { action: (s: SendState) => Promise<SendState>; count: number }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form
      action={run}
      onSubmit={(e) => { if (!window.confirm(`Send this campaign to ${count} ${count === 1 ? "person" : "people"} now?`)) e.preventDefault(); }}
      className="flex flex-col gap-2"
    >
      <button className={`${btnPrimary} h-10`} disabled={pending || count === 0}>{pending ? "Sending…" : `Send to ${count} ${count === 1 ? "person" : "people"}`}</button>
      {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
      {state?.ok && <p role="status" className="text-ok-fg">{state.ok}</p>}
    </form>
  );
}
