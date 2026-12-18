"use client";
import { useActionState } from "react";
import { sendTestEmail } from "@/actions/settings";
import { btnPrimary } from "./ui";

export function TestEmailForm({ defaultTo }: { defaultTo: string }) {
  const [state, run, pending] = useActionState(sendTestEmail, undefined);
  return (
    <form action={run} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input className="input" name="to" type="email" aria-label="Test address" defaultValue={defaultTo} />
        <button className={`${btnPrimary} h-9 shrink-0`} disabled={pending}>{pending ? "Sending…" : "Send"}</button>
      </div>
      {state?.error && <p role="alert" className="text-danger-fg">{state.error}</p>}
      {state?.ok && <p role="status" className="text-ok-fg">{state.ok}</p>}
    </form>
  );
}
