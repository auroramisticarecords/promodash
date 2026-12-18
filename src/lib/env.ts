import { z } from "zod";

const optional = z.string().optional().transform((v) => v || undefined);
const DEV_SECRET = "dev-secret-change-me-dev-secret-change-me";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3300"),
  BETTER_AUTH_SECRET: optional.pipe(z.string().min(32).default(DEV_SECRET)),
  ADMIN_EMAILS: z.string().default(""),
  DATABASE_PATH: z.string().default("./data/promo.db"),
  STORAGE_DIR: z.string().default("./data/uploads"),
  RESEND_API_KEY: optional,
  RESEND_WEBHOOK_SECRET: optional,
  EMAIL_FROM: z.string().default("Aurora Mística <promo@example.com>"),
  EMAIL_REPLY_TO: optional,
  LABEL_ADDRESS: z.string().default("Aurora Mística Records, Portugal"),
});

export const env = schema.parse(process.env);
export const isProd = env.NODE_ENV === "production";

/** Lower-cased addresses allowed into the dashboard. */
export const adminEmails = new Set(
  env.ADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

// In production, refuse development defaults: a known secret would let anyone forge sessions,
// and without Resend, sign-in codes and promos would only reach the log.
if (isProd && process.env.NEXT_PHASE !== "phase-production-build") {
  const missing = [
    env.BETTER_AUTH_SECRET === DEV_SECRET && "BETTER_AUTH_SECRET",
    !env.RESEND_API_KEY && "RESEND_API_KEY",
    env.APP_URL.startsWith("http://localhost") && "APP_URL",
    adminEmails.size === 0 && "ADMIN_EMAILS",
  ].filter(Boolean);
  if (missing.length) throw new Error(`Set ${missing.join(", ")} before running in production`);
}
