"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { contacts, listMembers, lists, type ContactType, type EmailStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

const TYPES = ["dj", "radio", "press", "other"] as const;
const contactInput = z.object({
  name: z.string().trim().min(1, "Add a name").max(160),
  email: z.string().trim().toLowerCase().email("That email doesn't look right"),
  type: z.enum(TYPES),
  country: z.string().trim().max(60),
  links: z.string().trim().max(1000),
  notes: z.string().trim().max(4000),
});

export type ContactFormState = { error?: string; ok?: boolean } | undefined;

function read(fd: FormData) {
  return contactInput.safeParse(Object.fromEntries(["name", "email", "type", "country", "links", "notes"].map((k) => [k, fd.get(k) ?? ""])));
}

/** Replace a contact's list memberships with the checked "lists" boxes. */
async function setLists(contactId: string, listIds: string[]) {
  db.transaction((tx) => {
    tx.delete(listMembers).where(eq(listMembers.contactId, contactId)).run();
    for (const listId of listIds) tx.insert(listMembers).values({ listId, contactId }).onConflictDoNothing().run();
  });
}

export async function saveContact(id: string | null, _: ContactFormState, fd: FormData): Promise<ContactFormState> {
  await requireAdmin();
  const parsed = read(fd);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const listIds = fd.getAll("lists").map(String);
  const [clash] = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.email, parsed.data.email));
  if (clash && clash.id !== id) return { error: "Another contact already has this email" };
  let contactId = id;
  if (id) await db.update(contacts).set(parsed.data).where(eq(contacts.id, id));
  else [{ id: contactId }] = (await db.insert(contacts).values(parsed.data).returning({ id: contacts.id })) as [{ id: string }];
  await setLists(contactId!, listIds);
  revalidatePath("/contacts");
  revalidatePath("/lists", "layout");
  if (!id) redirect(`/contacts?id=${contactId}`);
  return { ok: true };
}

export async function deleteContact(id: string) {
  await requireAdmin();
  await db.delete(contacts).where(eq(contacts.id, id));
  revalidatePath("/contacts");
  redirect("/contacts");
}

/** Lets a suppressed address receive promos again, e.g. after they ask to be re-added. */
export async function reactivateContact(id: string) {
  await requireAdmin();
  await db.update(contacts).set({ emailStatus: "active" satisfies EmailStatus }).where(eq(contacts.id, id));
  revalidatePath("/contacts");
}

export async function addToList(listId: string, contactIds: string[]) {
  await requireAdmin();
  if (!contactIds.length) return;
  await db.insert(listMembers).values(contactIds.map((contactId) => ({ listId, contactId }))).onConflictDoNothing();
  revalidatePath("/contacts");
  revalidatePath("/lists", "layout");
}

export async function removeFromList(listId: string, contactId: string) {
  await requireAdmin();
  await db.delete(listMembers).where(and(eq(listMembers.listId, listId), eq(listMembers.contactId, contactId)));
  revalidatePath("/lists", "layout");
  revalidatePath("/contacts");
}

/** Minimal CSV: quoted fields, commas or semicolons, first row is the header. */
function parseCsv(text: string): string[][] {
  const sep = (text.split("\n")[0] ?? "").includes(";") && !(text.split("\n")[0] ?? "").includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

export type ImportState = { error?: string; added?: number; updated?: number; skipped?: string[] } | undefined;

/**
 * Columns (any order, case ignored): name, email, type, country, lists, notes.
 * "lists" holds list names separated by "|"; missing lists are created. Existing emails are updated.
 */
export async function importContacts(_: ImportState, fd: FormData): Promise<ImportState> {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV file" };
  if (file.size > 5 * 1024 * 1024) return { error: "CSV files up to 5 MB" };
  const [header, ...rows] = parseCsv(await file.text());
  if (!header) return { error: "The file is empty" };
  const col = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name);
  const at = { name: col("name"), email: col("email"), type: col("type"), country: col("country"), lists: col("lists"), notes: col("notes") };
  if (at.email < 0) return { error: "The first row needs an \"email\" column" };
  const existingLists = await db.select().from(lists);
  const listId = async (name: string) => {
    const found = existingLists.find((l) => l.name.toLowerCase() === name.toLowerCase());
    if (found) return found.id;
    const [l] = await db.insert(lists).values({ name }).returning();
    existingLists.push(l!);
    return l!.id;
  };
  let added = 0;
  let updated = 0;
  const skipped: string[] = [];
  for (const [i, r] of rows.entries()) {
    const get = (k: keyof typeof at) => (at[k] >= 0 ? (r[at[k]] ?? "").trim() : "");
    const type = get("type").toLowerCase();
    const parsed = contactInput.safeParse({
      email: get("email"),
      name: get("name") || get("email").split("@")[0],
      type: (TYPES as readonly string[]).includes(type) ? (type as ContactType) : "dj",
      country: get("country"),
      links: "",
      notes: get("notes"),
    });
    if (!parsed.success) {
      skipped.push(`Row ${i + 2}: ${parsed.error.issues[0]?.message}`);
      continue;
    }
    const [existing] = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.email, parsed.data.email));
    let id = existing?.id;
    if (id) {
      const { links: _l, ...rest } = parsed.data;
      await db.update(contacts).set(rest).where(eq(contacts.id, id));
      updated++;
    } else {
      [{ id }] = (await db.insert(contacts).values(parsed.data).returning({ id: contacts.id })) as [{ id: string }];
      added++;
    }
    for (const name of get("lists").split("|").map((s) => s.trim()).filter(Boolean)) {
      await db.insert(listMembers).values({ listId: await listId(name), contactId: id! }).onConflictDoNothing();
    }
  }
  revalidatePath("/contacts");
  revalidatePath("/lists", "layout");
  return { added, updated, skipped: skipped.slice(0, 20) };
}

const listInput = z.object({ name: z.string().trim().min(1, "Name the list").max(120), description: z.string().trim().max(500) });

export async function saveList(id: string | null, _: ContactFormState, fd: FormData): Promise<ContactFormState> {
  await requireAdmin();
  const parsed = listInput.safeParse({ name: fd.get("name") ?? "", description: fd.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (id) {
    await db.update(lists).set(parsed.data).where(eq(lists.id, id));
    revalidatePath("/lists", "layout");
    return { ok: true };
  }
  const [l] = await db.insert(lists).values(parsed.data).returning({ id: lists.id });
  revalidatePath("/lists", "layout");
  redirect(`/lists/${l!.id}`);
}

export async function deleteList(id: string) {
  await requireAdmin();
  await db.delete(lists).where(eq(lists.id, id));
  revalidatePath("/lists", "layout");
  redirect("/lists");
}

/** Bulk-add from the Contacts table's checkboxes. */
export async function addSelectedToList(fd: FormData) {
  const listId = String(fd.get("listId") ?? "");
  const ids = fd.getAll("ids").map(String);
  if (!listId || !ids.length) return;
  const valid = await db.select({ id: contacts.id }).from(contacts).where(inArray(contacts.id, ids));
  await addToList(listId, valid.map((c) => c.id));
}
