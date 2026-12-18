import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { db, schema } from "./db/index.ts";
import { adminEmails, env } from "./env.ts";
import { sendOtpEmail } from "./mailer.ts";

const NOT_ALLOWED = "This email can't sign in. Ask the label to add you.";
const allowed = (email: unknown) => typeof email === "string" && adminEmails.has(email.trim().toLowerCase());

export const auth = betterAuth({
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  // An emailed code is the only way in: no passwords, no social providers.
  emailAndPassword: { enabled: false },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 60 * 5 } },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp }) {
        // Not awaited, so the response time doesn't reveal anything; failures are logged.
        sendOtpEmail(email, otp).catch((e) => console.error("[auth] failed to send sign-in code", e));
      },
    }),
    nextCookies(),
  ],
  hooks: {
    // Deny by default: any endpoint that takes an email only works for addresses on ADMIN_EMAILS.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path.includes("password")) throw new APIError("FORBIDDEN", { message: "Passwords aren't used here" });
      const body = ctx.body as { email?: unknown; newEmail?: unknown } | undefined;
      for (const email of [body?.email, body?.newEmail].filter((e) => e !== undefined)) {
        if (!allowed(email)) throw new APIError("FORBIDDEN", { message: NOT_ALLOWED });
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        async before(user) {
          if (!allowed(user.email)) throw new APIError("FORBIDDEN", { message: NOT_ALLOWED });
          return { data: { ...user, name: user.name || user.email.split("@")[0]! } };
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
