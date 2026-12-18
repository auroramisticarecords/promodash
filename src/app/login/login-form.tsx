"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (step === "email") {
      const { error } = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" });
      if (error) setError(error.message ?? "Couldn't send the code");
      else setStep("code");
    } else {
      const { error } = await authClient.signIn.emailOtp({ email: email.trim(), otp: otp.trim() });
      if (error) setError(error.message ?? "That code didn't work");
      else {
        router.push("/releases");
        router.refresh();
        return;
      }
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
      {step === "email" ? (
        <label className="field">
          Email
          <input className="input" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      ) : (
        <label className="field">
          Code sent to {email}
          <input
            className="input tabular text-center text-lg tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      )}
      {error && <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-danger-fg">{error}</p>}
      <button className={`${btnPrimary} h-10`} disabled={busy}>
        {step === "email" ? "Email me a code" : "Sign in"}
      </button>
      {step === "code" && (
        <button type="button" className="text-muted underline" onClick={() => { setStep("email"); setOtp(""); setError(null); setBusy(false); }}>
          Use another email
        </button>
      )}
    </form>
  );
}
