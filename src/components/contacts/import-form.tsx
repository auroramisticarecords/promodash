"use client";
import { useActionState } from "react";
import { importContacts } from "@/actions/contacts";
import { btn } from "../ui";

export function ImportForm() {
  const [state, run, pending] = useActionState(importContacts, undefined);
  return (
    <form action={run} className="flex flex-col gap-3">
      <p className="text-muted">
        A CSV with a header row. Columns: <code>name</code>, <code>email</code>, <code>type</code> (dj, radio, press, other), <code>country</code>, <code>lists</code> (names separated by |), <code>notes</code>.
        Existing emails are updated; missing lists are created.
      </p>
      <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
      <div className="flex items-center gap-3">
        <button className={btn} disabled={pending}>{pending ? "Importing…" : "Import"}</button>
        {state?.error && <span role="alert" className="text-danger-fg">{state.error}</span>}
        {state?.added !== undefined && <span role="status" className="text-ok-fg">{state.added} added, {state.updated} updated{state.skipped?.length ? `, ${state.skipped.length} skipped` : ""}</span>}
      </div>
      {!!state?.skipped?.length && <ul className="list-disc pl-5 text-xs text-muted">{state.skipped.map((s) => <li key={s}>{s}</li>)}</ul>}
    </form>
  );
}
