import { Resend } from "resend";
import { env, isProd } from "./env.ts";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
export const resendConfigured = !!resend;

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Sent back on every webhook event, so events can be matched to campaign and recipient. */
  tags?: { name: string; value: string }[];
};

const base = () => ({ from: env.EMAIL_FROM, ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}) });

/** One email. Without RESEND_API_KEY it is printed to the log (development only). */
export async function sendEmail(mail: OutgoingEmail, devLog: string): Promise<string | null> {
  if (!resend) {
    if (!isProd) console.log(`\n[mail] ${devLog}\n`);
    return null;
  }
  const { data, error } = await resend.emails.send({ ...base(), ...mail });
  if (error) throw new Error(`Resend: ${error.message}`);
  return data?.id ?? null;
}

/**
 * Many emails, 100 per request (Resend's batch limit). Returns the Resend id of each email, in order,
 * or null for each when Resend isn't configured (the links are logged instead).
 */
export async function sendBatch(mails: OutgoingEmail[], devLog: (m: OutgoingEmail) => string): Promise<(string | null)[]> {
  if (!resend) {
    if (!isProd) for (const m of mails) console.log(`[mail] ${devLog(m)}`);
    return mails.map(() => null);
  }
  const ids: (string | null)[] = [];
  for (let i = 0; i < mails.length; i += 100) {
    const chunk = mails.slice(i, i + 100);
    const { data, error } = await resend.batch.send(chunk.map((m) => ({ ...base(), ...m })));
    if (error) throw new Error(`Resend: ${error.message}`);
    ids.push(...chunk.map((_, j) => data?.data[j]?.id ?? null));
  }
  return ids;
}

export const sendOtpEmail = (to: string, otp: string) =>
  sendEmail(
    {
      to,
      subject: `${otp} is your Aurora Mística sign-in code`,
      text: `Your sign-in code is ${otp}. It expires in 5 minutes.`,
      html: `<!DOCTYPE html><html><body style="margin:0;background:#f4f4f6;font-family:Inter,-apple-system,Helvetica,Arial,sans-serif;color:#2e2f38">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:48px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #e9e9ed;border-radius:16px">
<tr><td style="padding:32px"><p style="margin:0 0 6px;font-size:12px;letter-spacing:3px;color:#5c5e70">AURORA MÍSTICA</p>
<h1 style="margin:0 0 16px;font-size:20px;color:#0e121b">Your sign-in code</h1>
<div style="padding:18px;border-radius:12px;background:#f4f4f6;text-align:center;font-family:Menlo,Consolas,monospace;font-size:30px;font-weight:600;letter-spacing:8px;color:#0e121b">${otp}</div>
<p style="margin:16px 0 0;font-size:13px;color:#5c5e70">It expires in 5 minutes. If you didn't ask for it, ignore this email.</p></td></tr></table>
</td></tr></table></body></html>`,
    },
    `sign-in code for ${to}: ${otp}`,
  );
