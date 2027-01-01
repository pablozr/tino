import { addDays, weekStart, weekdayOf } from "../shared/date.rules.ts";
import type { Routine, RoutineDay, WeekChange, WeekClosing } from "./routine.types.ts";

/** A posição na semana que começa na segunda: 0 = segunda, 6 = domingo. */
const position = (weekday: number) => (weekday + 6) % 7;

const byPosition = (a: RoutineDay, b: RoutineDay) => position(a.weekday) - position(b.weekday);

/**
 * O resumo da semana passada, se ela ainda não foi fechada. `studiedOn` e `lessonsOn` são datas locais, uma por
 * estudo e por aula concluída. Só a última semana entra: as anteriores não se acumulam.
 */
export function weekClosing({ routine, today, studiedOn, lessonsOn }: { routine: Routine; today: string; studiedOn: string[]; lessonsOn: string[] }): Omit<WeekClosing, "revision"> | null {
  const week = addDays(weekStart(today), -7);
  const before = addDays(week, -7);
  if (routine.days.length === 0 || (routine.closedWeek !== null && routine.closedWeek >= week)) return null;

  const inWeek = (date: string, start = week) => weekStart(date) === start;
  const studied = new Set(studiedOn);
  const studiedDays = [...studied].filter((date) => inWeek(date)).length;
  const days = [...routine.days].sort(byPosition);
  const dateOf = (day: RoutineDay, start: string) => addDays(start, position(day.weekday));
  const agreedOn = (day: RoutineDay, start: string) => day.since !== undefined && day.since <= dateOf(day, start);

  const known = days.every((day) => day.since !== undefined);
  const agreed = known ? days.filter((day) => agreedOn(day, week)) : [];
  // A rotina começou depois, ou não se sabe quando: sem estudo, não há o que dizer sem acusar falta.
  if (agreed.length === 0 && (known || studiedDays === 0)) return null;

  // Duas semanas inteiras sem estudo são uma ausência da pessoa, não de um dia da rotina.
  const present = [...studied].some((date) => inWeek(date) || inWeek(date, before));
  const missed = agreed.filter((day) => agreedOn(day, before) && !studied.has(dateOf(day, week)) && !studied.has(dateOf(day, before)));
  return {
    week,
    weekdays: days.map((day) => day.weekday),
    studied: studiedDays,
    agreed: agreed.length === 0 ? null : { total: agreed.length, studied: agreed.filter((day) => studied.has(dateOf(day, week))).length },
    lessons: lessonsOn.filter((date) => inWeek(date)).length,
    fulfilled: agreed.length > 0 && studiedDays > 0 && studiedDays >= agreed.length - routine.slack,
    drop: present && days.length > 1 ? (missed.at(-1)?.weekday ?? null) : null,
  };
}

/** Anota desde quando cada dia vale: a data já gravada ou, no dia novo e no que não tinha data, hoje. */
export function stampRoutine(before: Routine, after: Routine, today: string): Routine {
  const since = new Map(before.days.map((day) => [day.weekday, day.since]));
  return { ...after, days: after.days.map((day) => ({ ...day, since: since.get(day.weekday) ?? today })) };
}

/** Os minutos mais usados na rotina; no empate, os menores. */
function usualMinutes(days: RoutineDay[]): number {
  const uses = (minutes: number) => days.filter((day) => day.minutes === minutes).length;
  return days.map((day) => day.minutes).sort((a, b) => uses(b) - uses(a) || a - b)[0] ?? 25;
}

function changedDays(days: RoutineDay[], change: WeekChange): RoutineDay[] {
  if (change.action === "keep") return days;
  if (change.action === "remove") return days.filter((day) => day.weekday !== change.weekday);
  return change.weekdays
    .map((weekday) => days.find((day) => day.weekday === weekday) ?? { weekday, cue: null, time: null, minutes: usualMinutes(days) })
    .sort(byPosition);
}

/** A rotina depois da resposta ao resumo de `week`, que então não aparece de novo. */
export function closeWeek(routine: Routine, week: string, change: WeekChange, today: string): Routine {
  const days = changedDays(routine.days, change);
  const closedWeek = routine.closedWeek !== null && routine.closedWeek > week ? routine.closedWeek : week;
  return stampRoutine(routine, { ...routine, days, slack: Math.min(routine.slack, Math.max(0, days.length - 1)), closedWeek }, today);
}
