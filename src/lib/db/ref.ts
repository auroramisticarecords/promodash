import { sql } from "drizzle-orm";

/**
 * Fully qualified id columns for correlated subqueries in sql`…`. In a query over one table,
 * Drizzle writes a column as bare "id", which inside a subquery resolves to the subquery's own
 * table. These always name the outer row.
 */
export const ref = {
  releases: sql.raw(`"releases"."id"`),
  campaigns: sql.raw(`"campaigns"."id"`),
  contacts: sql.raw(`"contacts"."id"`),
  lists: sql.raw(`"lists"."id"`),
  recipients: sql.raw(`"recipients"."id"`),
};
