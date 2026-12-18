import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth.ts";
import { adminEmails } from "./env.ts";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** For pages, actions and route handlers of the dashboard: a signed-in admin, or off to /login. */
export async function requireAdmin() {
  const session = await getSession();
  // Someone removed from ADMIN_EMAILS loses access at once, even with a live session.
  if (!session || !adminEmails.has(session.user.email.toLowerCase())) redirect("/login");
  return session;
}

/** For route handlers that should answer 401 instead of redirecting. */
export async function isAdmin() {
  const session = await getSession();
  return !!session && adminEmails.has(session.user.email.toLowerCase());
}
