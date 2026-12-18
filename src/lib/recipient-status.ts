import { sql } from "drizzle-orm";
import { recipients, type RecipientStatus } from "./db/schema.ts";

const RANK: Partial<Record<RecipientStatus, number>> = { queued: 0, sent: 1, delivered: 2, opened: 3, clicked: 4 };

/** SQL for "move the status forward to `to`", never backwards, and never out of bounced/complained/failed. */
export const forwardStatus = (to: RecipientStatus) =>
  sql`case when ${recipients.status} in ('bounced','complained','failed') then ${recipients.status}
      when (case ${recipients.status} when 'queued' then 0 when 'sent' then 1 when 'delivered' then 2 when 'opened' then 3 when 'clicked' then 4 else 0 end) < ${RANK[to]} then ${to}
      else ${recipients.status} end`;
