"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Icon, type IconName } from "./icons";
import { ThemeToggle } from "./theme-toggle";
import { Avatar, cx, Mark } from "./ui";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/releases", label: "Releases", icon: "releases" },
  { href: "/campaigns", label: "Campaigns", icon: "campaigns" },
  { href: "/contacts", label: "Contacts", icon: "contacts" },
  { href: "/lists", label: "Lists", icon: "lists" },
  { href: "/analytics", label: "Analytics", icon: "analytics" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export function Shell({ user, children }: { user: { name: string; email: string }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const on = (href: string) => path === href || path.startsWith(`${href}/`);
  const signOut = async () => {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  };
  return (
    <div className="flex min-h-screen flex-col gap-2.5 bg-canvas p-2.5 md:flex-row">
      <nav aria-label="Main" className="flex shrink-0 flex-col gap-0.5 rounded-[14px] border border-line bg-panel p-2 md:sticky md:top-2.5 md:h-[calc(100vh-20px)] md:w-[216px]">
        <Link href="/releases" className="flex items-center gap-2.5 px-2 pt-2.5 pb-3.5">
          <Mark size={26} />
          <span className="font-display text-xs tracking-[0.18em]">AURORA MÍSTICA</span>
        </Link>
        <div className="flex flex-row flex-wrap gap-0.5 md:flex-col">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={on(n.href) ? "page" : undefined}
              className={cx("flex h-[34px] items-center gap-2.5 rounded-[9px] px-2.5 font-medium transition-colors", on(n.href) ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-band hover:text-fg")}
            >
              <Icon name={n.icon} />
              {n.label}
            </Link>
          ))}
        </div>
        <div className="mt-auto flex h-11 items-center gap-2 pr-1 pl-2">
          <Avatar name={user.name} size={22} />
          <span className="min-w-0 flex-1 truncate font-medium" title={user.email}>{user.name}</span>
          <button type="button" onClick={signOut} className="rounded-md px-1.5 py-1 text-xs text-muted hover:bg-band hover:text-fg">Sign out</button>
          <ThemeToggle className="inline-flex size-8 items-center justify-center rounded-lg border border-line-strong bg-panel text-muted hover:text-fg" />
        </div>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col gap-2.5">{children}</main>
    </div>
  );
}
