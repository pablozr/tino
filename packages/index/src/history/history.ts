import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { StudyHistory } from "@tino/core";

const rowSchema = z.object({
  date: z.string(),
  source: z.enum(["agent", "fallback"]),
  items_total: z.number(),
  items_done: z.number(),
  minutes_planned: z.number(),
  minutes_done: z.number(),
});

/** Sessões de `since` (inclusive) em diante, em ordem de data; `null` traz todas. */
export function readHistory(db: DatabaseSync, since: string | null): StudyHistory {
  const rows = db
    .prepare(
      `SELECT date, source, items_total, items_done, minutes_planned, minutes_done
       FROM sessions WHERE date >= ? ORDER BY date`,
    )
    .all(since ?? "");
  return {
    sessions: z.array(rowSchema).parse(rows).map((row) => ({
      date: row.date,
      source: row.source,
      itemsTotal: row.items_total,
      itemsDone: row.items_done,
      minutesPlanned: row.minutes_planned,
      minutesDone: row.minutes_done,
    })),
  };
}
