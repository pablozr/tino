import { weekdayOf } from "../shared/date.rules.ts";
import { nextStudyDay } from "./routine.rules.ts";
import type { Routine, StudyDay } from "./routine.types.ts";

const DEFAULT_DAILY_MINUTES = 25;

/** O dia `today` (data local): a rotina com dias manda; sem ela, valem os minutos do plano. */
export function studyDay(routine: Routine, dailyMinutes: number | undefined, today: string): StudyDay {
  const next = nextStudyDay(routine, today);
  if (next === null) return { source: "plan", free: false, minutes: dailyMinutes ?? DEFAULT_DAILY_MINUTES, cue: null, time: null, next: null };
  const weekday = weekdayOf(today);
  const day = routine.days.find((entry) => entry.weekday === weekday);
  return {
    source: "routine",
    free: day === undefined,
    minutes: day?.minutes ?? null,
    cue: day?.cue ?? null,
    time: day?.time ?? null,
    next: { date: next.date, weekday: next.day.weekday, cue: next.day.cue, time: next.day.time, minutes: next.day.minutes },
  };
}
