import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, weekdayOf, weekStart } from "../shared/date.rules.ts";
import { emptyRoutine, minutesToday, nextStudyDay, suggestedSlack } from "./routine.rules.ts";
import { routineSchema } from "./routine.schema.ts";
import type { Routine, RoutineDay } from "./routine.types.ts";

const day = (weekday: number, over: Partial<RoutineDay> = {}): RoutineDay => ({ weekday, cue: null, time: null, minutes: 25, ...over });
const routine = (days: RoutineDay[], over: Partial<Routine> = {}): Routine => ({ version: 1, days, slack: 0, closedWeek: null, ...over });
const accepts = (value: unknown) => routineSchema.safeParse(value).success;

describe("formato da rotina", () => {
  it("aceita a rotina completa e a vazia", () => {
    const full = routine([day(1, { cue: "Depois do jantar", time: "19:30" }), day(3), day(6, { minutes: 60 })], { slack: 1, closedWeek: "2026-12-28" });
    expect(routineSchema.parse(full)).toEqual(full);
    expect(routineSchema.parse(emptyRoutine())).toEqual(emptyRoutine());
  });

  it("recusa dia da semana repetido ou fora de 0 a 6", () => {
    expect(accepts(routine([day(1), day(1)]))).toBe(false);
    expect(accepts(routine([day(7)]))).toBe(false);
    expect(accepts(routine([day(-1)]))).toBe(false);
  });

  it("limita o gatilho a 80 caracteres e recusa gatilho em branco", () => {
    expect(accepts(routine([day(1, { cue: "a".repeat(80) })]))).toBe(true);
    expect(accepts(routine([day(1, { cue: "a".repeat(81) })]))).toBe(false);
    expect(accepts(routine([day(1, { cue: "  " })]))).toBe(false);
  });

  it("exige horário HH:MM de 24 horas", () => {
    for (const time of ["00:00", "09:05", "23:59"]) expect(accepts(routine([day(1, { time })]))).toBe(true);
    for (const time of ["24:00", "9:05", "12:60", "19:30:00", ""]) expect(accepts(routine([day(1, { time })]))).toBe(false);
  });

  it("aceita só de 10 a 90 minutos inteiros", () => {
    for (const minutes of [10, 90]) expect(accepts(routine([day(1, { minutes })]))).toBe(true);
    for (const minutes of [9, 91, 25.5]) expect(accepts(routine([day(1, { minutes })]))).toBe(false);
  });

  it("recusa folga acima de 2 ou que não deixe nenhum dia de estudo", () => {
    expect(accepts(routine([day(1), day(2), day(3)], { slack: 2 }))).toBe(true);
    expect(accepts(routine([day(1), day(2)], { slack: 2 }))).toBe(false);
    expect(accepts(routine([day(1)], { slack: 1 }))).toBe(false);
    expect(accepts(routine([], { slack: 1 }))).toBe(false);
    expect(accepts(routine([0, 1, 2, 3, 4].map((n) => day(n)), { slack: 3 }))).toBe(false);
  });

  it("só aceita uma segunda-feira que existe como semana fechada", () => {
    expect(accepts(routine([], { closedWeek: "2026-12-28" }))).toBe(true);
    for (const closedWeek of ["2026-12-29", "2026-12-27", "2026-02-30", "28/12/2026"]) expect(accepts(routine([], { closedWeek }))).toBe(false);
  });

  it("recusa versão desconhecida", () => {
    expect(accepts({ ...emptyRoutine(), version: 2 })).toBe(false);
  });
});

describe("semana", () => {
  it("começa na segunda, inclusive na virada do ano", () => {
    expect(weekdayOf("2026-12-27")).toBe(0);
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart("2027-01-04")).toBe("2027-01-04");
  });
});

describe("próximo dia de estudo", () => {
  it("é o primeiro dia da rotina depois de hoje, com a data", () => {
    const plan = routine([day(6, { minutes: 60 }), day(1), day(3)]);
    expect(nextStudyDay(plan, "2026-12-28")).toEqual({ date: "2026-12-30", day: day(3) });
    expect(nextStudyDay(plan, "2026-12-30")).toEqual({ date: "2027-01-02", day: day(6, { minutes: 60 }) });
    expect(nextStudyDay(plan, "2027-01-02")?.date).toBe("2027-01-04");
  });

  it("com um dia só, é o mesmo dia da semana seguinte", () => {
    expect(nextStudyDay(routine([day(1)]), "2026-12-28")?.date).toBe("2027-01-04");
  });

  it("não existe na rotina vazia", () => {
    expect(nextStudyDay(emptyRoutine(), "2026-12-28")).toBeNull();
  });

  it("não pula nem repete dia ao longo de dois anos", () => {
    const daily = routine([0, 1, 2, 3, 4, 5, 6].map((n) => day(n)));
    for (let n = 0; n < 730; n++) {
      const date = addDays("2026-01-01", n);
      expect(nextStudyDay(daily, date)?.date).toBe(addDays(date, 1));
    }
  });
});

describe("minutos de hoje", () => {
  it("vêm do dia da rotina; dia livre é null", () => {
    const plan = routine([day(5, { minutes: 40 })]);
    expect(minutesToday(plan, "2027-01-01")).toBe(40);
    expect(minutesToday(plan, "2027-01-02")).toBeNull();
    expect(minutesToday(emptyRoutine(), "2027-01-01")).toBeNull();
  });
});

describe("dia local com horário de verão", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("usa a data do relógio local nos dias de 23 e de 25 horas", async () => {
    vi.stubEnv("TZ", "America/New_York");
    vi.resetModules();
    const { toLocalDate } = await import("../shared/date.rules.ts");
    const sunday = routine([day(0, { minutes: 50 }), day(1)]);
    for (const [year, month, date, next] of [[2027, 2, 14, "2027-03-15"], [2027, 10, 7, "2027-11-08"]] as const) {
      expect(new Date(year, month, date, 0, 30).getTimezoneOffset()).not.toBe(new Date(year, month, date, 23, 30).getTimezoneOffset());
      for (const hour of [0, 23]) {
        const today = toLocalDate(new Date(year, month, date, hour, 30));
        expect(minutesToday(sunday, today)).toBe(50);
        expect(nextStudyDay(sunday, today)?.date).toBe(next);
      }
    }
  });
});

describe("folga sugerida", () => {
  it("é 1 até quatro dias e 2 a partir de cinco, sempre menor que o número de dias", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(suggestedSlack)).toEqual([0, 0, 1, 1, 1, 2, 2, 2]);
  });
});
