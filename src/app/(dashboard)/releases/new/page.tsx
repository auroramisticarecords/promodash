import type { Metadata } from "next";
import { createRelease } from "@/actions/releases";
import { ReleaseForm } from "@/components/releases/release-form";
import { Crumbs } from "@/components/ui";

export const metadata: Metadata = { title: "New release" };

export default function NewReleasePage() {
  return (
    <>
      <Crumbs items={[["Releases", "/releases"], ["New release"]]} />
      <p className="px-1.5 text-muted">Start with the details. Artwork and WAVs come next.</p>
      <div className="max-w-[900px]"><ReleaseForm action={createRelease} submitLabel="Create and add tracks" /></div>
    </>
  );
}
