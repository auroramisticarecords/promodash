import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, recipients } from "@/lib/db/schema";

/** RFC 8058 one-click unsubscribe, POSTed by mail apps from the List-Unsubscribe header. */
export async function POST(_req: Request, ctx: RouteContext<"/api/unsubscribe/[token]">) {
  const { token } = await ctx.params;
  const [r] = await db.select({ contactId: recipients.contactId }).from(recipients).where(eq(recipients.token, token));
  if (r) await db.update(contacts).set({ emailStatus: "unsubscribed" }).where(eq(contacts.id, r.contactId));
  return new Response("Unsubscribed");
}
