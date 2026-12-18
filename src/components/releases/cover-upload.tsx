"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { btn, Card, Cover, H2 } from "../ui";

export function CoverUpload({ releaseId, hasCover }: { releaseId: string; hasCover: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [v, setV] = useState(0);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("file", file);
    const res = await fetch(`/api/releases/${releaseId}/cover`, { method: "POST", body: fd });
    if (!res.ok) setError(await res.text());
    setBusy(false);
    setV((x) => x + 1);
    router.refresh();
  }

  return (
    <Card>
      <H2>Artwork</H2>
      <div className="mt-3" key={v}>
        <Cover releaseId={`${releaseId}?v=${v}`} hasCover={hasCover} size={340} className="aspect-square h-auto! w-full! rounded-[10px]" />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{busy ? "Uploading…" : "Square JPEG or PNG, 3000 × 3000 is ideal"}</span>
        <button type="button" className={`${btn} h-[30px]`} onClick={() => input.current?.click()} disabled={busy}>{hasCover ? "Replace" : "Upload"}</button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      {error && <p role="alert" className="mt-2 text-danger-fg">{error}</p>}
    </Card>
  );
}
