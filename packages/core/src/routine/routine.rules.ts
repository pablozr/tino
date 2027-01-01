import { addDays, weekdayOf } from "../shared/date.rules.ts";
import type { Routine, RoutineDay } from "./routine.types.ts";

export function emptyRoutine(): Routine {
  return { version: 1, days: [], slack: 0, closedWeek: null };
}

function dayFor(routine: Routine, date: string): RoutineDay | undefined {
  const weekday = weekdayOf(date);
  return routine.days.find((day) => day.weekday === weekday);
}

/** O primeiro dia da rotina depois de `today` (data local); null na rotina vazia. */
export function nextStudyDay(routine: Routine, today: string): { date: string; day: RoutineDay } | null {
  for (let n = 1; n <= 7; n++) {
    const date = addDays(today, n);
    const day = dayFor(routine, date);
    if (day) return { date, day };
  }
  return null;
}

/** Minutos combinados para `today` (data local); null em dia fora da rotina. */
export function minutesToday(routine: Routine, today: string): number | null {
  return dayFor(routine, today)?.minutes ?? null;
}

/** 1 até quatro dias e 2 a partir de cinco, sem nunca liberar todos os dias da rotina. */
export function suggestedSlack(studyDays: number): number {
  return Math.min(studyDays >= 5 ? 2 : 1, Math.max(0, studyDays - 1));
}
