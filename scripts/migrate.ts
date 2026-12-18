import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "../src/lib/db/index.ts";

migrate(db, { migrationsFolder: "./drizzle" });
console.log("Database is up to date");
