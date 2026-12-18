import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { env } from "../env.ts";
import * as schema from "./schema.ts";

function open() {
  mkdirSync(dirname(env.DATABASE_PATH), { recursive: true });
  const sqlite = new Database(env.DATABASE_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  return drizzle(sqlite, { schema });
}

// One connection per process; survive hot reloads in development.
const g = globalThis as unknown as { __promoDb?: ReturnType<typeof open> };
export const db = g.__promoDb ?? (g.__promoDb = open());
export { schema };
