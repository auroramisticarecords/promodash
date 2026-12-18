"use server";
import { z } from "zod";
import { sendEmail } from "@/lib/mailer";
import { requireAdmin } from "@/lib/session";

export type TestState = { error?: string; ok?: string } | undefined;

export async function sendTestEmail(_: TestState, fd: FormData): Promise<TestState> {
  const { user } = await requireAdmin();
  const to = String(fd.get("to") ?? user.email).trim();
  if (!z.string().email().safeParse(to).success) return { error: "Enter an email address" };
  try {
    const id = await sendEmail(
      { to, subject: "Test from Aurora Mística Promo", text: "Resend is connected. Campaign emails will go out from this address.", html: "<p>Resend is connected. Campaign emails will go out from this address.</p>" },
      `test email to ${to}`,
    );
    return { ok: id ? `Sent to ${to} (Resend id ${id})` : "Resend isn't connected: the email was printed to the server log" };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
