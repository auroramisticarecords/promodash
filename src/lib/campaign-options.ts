import "server-only";
import { asc, desc, sql } from "drizzle-orm";
import { db } from "./db/index.ts";
import { lists, releases } from "./db/schema.ts";
import { releaseName } from "./format.ts";
import { ref } from "./db/ref.ts";

/** Choices for the campaign form: releases that aren't closed, and lists with their active members. */
export async function campaignOptions() {
  const [rs, ls] = await Promise.all([
    db.select().from(releases).where(sql`${releases.status} != 'closed'`).orderBy(desc(releases.createdAt)),
    db
      .select({ id: lists.id, name: lists.name, count: sql<number>`(select count(*) from list_members m join contacts c on c.id = m.contact_id where m.list_id = ${ref.lists} and c.email_status = 'active')` })
      .from(lists)
      .orderBy(asc(lists.name)),
  ]);
  return {
    releases: rs.map((r) => ({ id: r.id, title: r.title, label: `${releaseName(r)}${r.catalogNumber ? ` [${r.catalogNumber}]` : ""}${r.status === "draft" ? " (draft)" : ""}` })),
    lists: ls,
    all: rs,
  };
}
