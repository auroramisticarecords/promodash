import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mark } from "@/components/ui";
import { adminEmails } from "@/lib/env";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session && adminEmails.has(session.user.email.toLowerCase())) redirect("/releases");
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-[380px] rounded-2xl border border-line bg-panel p-8">
        <Mark size={40} width={3.5} />
        <div className="mt-3 font-display text-sm tracking-[0.24em]">AURORA MÍSTICA</div>
        <h1 className="mt-6 text-xl font-semibold">Sign in to Promo</h1>
        <p className="mt-1 text-muted">We&apos;ll email you a 6-digit code.</p>
        <LoginForm />
      </div>
    </main>
  );
}
