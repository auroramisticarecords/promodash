import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { initials } from "@/lib/format";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const btn =
  "inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[9px] border border-line-strong bg-panel px-3.5 font-medium text-fg hover:bg-band disabled:opacity-50 cursor-pointer";
export const btnPrimary =
  "inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[9px] bg-primary px-3.5 font-medium text-primary-fg hover:opacity-90 disabled:opacity-50 cursor-pointer";
export const btnDanger =
  "inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[9px] border border-line-strong bg-panel px-3.5 font-medium text-danger-fg hover:bg-danger-bg cursor-pointer";

export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section className={cx("rounded-[14px] border border-line bg-panel px-5 py-[18px]", className)} {...p} />;
}

export function H2({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx("text-sm font-semibold", className)}>{children}</h2>;
}

export function PageTitle({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3 px-1.5 pt-1">
      <div className="min-w-[260px] flex-1">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        {sub && <div className="mt-1 text-muted">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

export function Crumbs({ items, children }: { items: [string, string?][]; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-2.5 px-1.5 pt-2.5 pb-1">
      <div className="min-w-[240px] flex-1 text-muted">
        {items.map(([label, href], i) =>
          href ? (
            <span key={i}>
              <Link href={href} className="hover:text-fg">{label}</Link> <span className="text-faint">/</span>{" "}
            </span>
          ) : (
            <span key={i} className="font-medium text-fg">{label}</span>
          ),
        )}
      </div>
      {children}
    </header>
  );
}

type Tone = "ok" | "warn" | "danger" | "info" | "accent" | "chip";
const tones: Record<Tone, string> = {
  ok: "bg-ok-bg text-ok-fg",
  warn: "bg-warn-bg text-warn-fg",
  danger: "bg-danger-bg text-danger-fg",
  info: "bg-info-bg text-info-fg",
  accent: "bg-accent-soft text-accent-text",
  chip: "bg-chip text-fg-secondary",
};
export function Pill({ tone = "chip", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-[11px] font-medium", tones[tone])}>{children}</span>;
}

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-chip font-semibold text-fg-secondary"
      style={{ width: size, height: size, fontSize: Math.max(10, size / 3) }}
    >
      {initials(name)}
    </span>
  );
}

export function Stars({ n }: { n: number }) {
  const r = Math.round(n);
  return (
    <span className="tracking-[1px] text-star" aria-label={`${n} of 5 stars`}>
      {"★".repeat(r)}
      <span className="text-faint">{"★".repeat(5 - r)}</span>
    </span>
  );
}

export function Kpis({ items, min = 150 }: { items: [string, ReactNode, ReactNode?][]; min?: number }) {
  return (
    <section aria-label="Key numbers" className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))` }}>
      {items.map(([label, value, sub]) => (
        <div key={label} className="rounded-xl border border-line bg-panel px-4 py-3.5">
          <div className="text-xs text-muted">{label}</div>
          <div className="tabular mt-1.5 text-[26px] font-semibold tracking-[-0.02em]">{value}</div>
          {sub !== undefined && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
        </div>
      ))}
    </section>
  );
}

/** Peak heights as bars. `played` colours the first fraction (0..1). */
export function Waveform({ peaks, played = 0, height = 28, className, colors }: { peaks: number[]; played?: number; height?: number; className?: string; colors?: [string, string] }) {
  const [on, off] = colors ?? ["var(--accent)", "var(--bar)"];
  const bars = peaks.length ? peaks : Array.from({ length: 80 }, () => 0.15);
  // Fewer, wider bars read better than one per pixel.
  const n = Math.min(bars.length, 100);
  const step = bars.length / n;
  return (
    <div aria-hidden="true" className={cx("flex min-w-0 items-center gap-[2px] overflow-hidden", className)} style={{ height }}>
      {Array.from({ length: n }, (_, i) => {
        const v = Math.max(...bars.slice(Math.floor(i * step), Math.floor((i + 1) * step) || Math.floor(i * step) + 1));
        return <span key={i} className="min-w-px flex-1 rounded-[1px]" style={{ height: `${Math.max(6, v * 100)}%`, background: i / n < played ? on : off }} />;
      })}
    </div>
  );
}

export function Mark({ size = 26, className, stroke = "currentColor", width = 5 }: { size?: number; className?: string; stroke?: string; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke={stroke} strokeWidth={width} aria-hidden="true" className={className}>
      <circle cx="50" cy="40" r="26" />
      <path d="M50 6 L10 94 M50 6 L90 94 M24 66 H76 M42 66 V94 M58 66 V94" />
    </svg>
  );
}

export function Cover({ releaseId, hasCover, size, className }: { releaseId: string; hasCover: boolean; size: number; className?: string }) {
  if (!hasCover)
    return (
      <div aria-hidden="true" className={cx("flex shrink-0 items-center justify-center rounded-lg bg-chip text-faint", className)} style={{ width: size, height: size }}>
        <Mark size={size / 3} width={3} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- uploaded files, served by our own route
  return <img src={`/api/files/cover/${releaseId}`} alt="" width={size} height={size} className={cx("shrink-0 rounded-lg object-cover", className)} style={{ width: size, height: size }} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed border-line-strong px-6 py-12 text-center">
      <div className="text-sm font-semibold">{title}</div>
      {children && <div className="mx-auto mt-1.5 max-w-md text-muted">{children}</div>}
    </div>
  );
}

export const th = "whitespace-nowrap border-b border-line px-2 py-2 text-left text-xs font-medium text-muted";
export const td = "border-b border-row px-2 py-2.5 align-middle";
