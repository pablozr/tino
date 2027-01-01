import { describe, expect, it } from "vitest";
import { emptyRoutine } from "./routine.rules.ts";
import type { Routine, RoutineDay } from "./routine.types.ts";
import { studyDay } from "./study-day.rules.ts";
import { studyDaySchema } from "./study-day.schema.ts";

const day = (weekday: number, over: Partial<RoutineDay> = {}): RoutineDay => ({ weekday, cue: null, time: null, minutes: 25, ...over });
const routine = (...days: RoutineDay[]): Routine => ({ version: 1, days, slack: 0, closedWeek: null });
const run = (input: Parameters<typeof studyDay>[0], dailyMinutes: number | undefined, today: string) => {
  const result = studyDay(input, dailyMinutes, today);
  expect(studyDaySchema.parse(result)).toEqual(result);
  return result;
};

// 30/11/2026 é segunda-feira.
describe("studyDay", () => {
  it("sem dias na rotina, valem os minutos do plano, e 25 sem plano", () => {
    const plan = { source: "plan", free: false, minutes: 40, cue: null, time: null, next: null };
    expect(run(emptyRoutine(), 40, "2026-11-30")).toEqual(plan);
    expect(run(emptyRoutine(), undefined, "2026-11-30")).toEqual({ ...plan, minutes: 25 });
  });

  it("em dia de estudo, valem os minutos, o gatilho e a hora da rotina", () => {
    const stored = routine(day(1, { cue: "Depois do jantar", time: "19:30", minutes: 35 }), day(4));
    expect(run(stored, 40, "2026-11-30")).toEqual({
      source: "routine", free: false, minutes: 35, cue: "Depois do jantar", time: "19:30",
      next: { date: "2026-12-03", weekday: 4, cue: null, time: null, minutes: 25 },
    });
  });

  it("em dia livre não há minutos, só o próximo dia de estudo", () => {
    expect(run(routine(day(1, { time: "08:00", minutes: 10 })), 40, "2026-12-01")).toEqual({
      source: "routine", free: true, minutes: null, cue: null, time: null,
      next: { date: "2026-12-07", weekday: 1, cue: null, time: "08:00", minutes: 10 },
    });
  });
});
