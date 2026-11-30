import type { TodaySession } from "../session/session.types.ts";
import type { SessionDaySummary } from "./history.types.ts";

export function summarizeSession(s: TodaySession): SessionDaySummary {
  const done = s.items.filter((i) => i.status === "done");
  return {
    date: s.date,
    source: s.source,
    itemsTotal: s.items.length,
    itemsDone: done.length,
    minutesPlanned: s.items.reduce((sum, i) => sum + i.minutes, 0),
    minutesDone: done.reduce((sum, i) => sum + i.minutes, 0),
  };
}
