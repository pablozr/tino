import { describe, expect, it } from "vitest";
import { emptyRoutine } from "./routine.rules.ts";
import { routineSchema } from "./routine.schema.ts";
import type { Routine } from "./routine.types.ts";
import { closeWeek, stampRoutine, weekClosing } from "./week-closing.rules.ts";
import { weekClosingSchema } from "./week-closing.schema.ts";

// Hoje é segunda, 21/12/2026: a semana passada vai de 14 a 20 e a anterior, de 7 a 13.
const TODAY = "2026-12-21";
const OLD = "2026-11-01";
const [MON, WED, SAT] = [1, 3, 6];
const day = (weekday: number, since: string | undefined = OLD) => ({ weekday, cue: null, time: null, minutes: 25, ...(since ? { since } : {}) });
const unknown = (weekday: number) => ({ weekday, cue: null, time: null, minutes: 25 });
const routine = (over: Partial<Routine> = {}): Routine => ({ version: 1, days: [day(MON), day(WED), day(SAT)], slack: 1, closedWeek: null, ...over });
const run = (over: Partial<Parameters<typeof weekClosing>[0]> = {}) => {
  const result = weekClosing({ routine: routine(), today: TODAY, studiedOn: ["2026-12-14", "2026-12-16"], lessonsOn: ["2026-12-16"], ...over });
  if (result) expect(weekClosingSchema.omit({ revision: true }).parse(result)).toEqual(result);
  return result;
};

describe("weekClosing", () => {
  it("resume a semana passada: dias combinados, aulas e a folga", () => {
    expect(run()).toEqual({ week: "2026-12-14", weekdays: [MON, WED, SAT], studied: 2, agreed: { total: 3, studied: 2 }, lessons: 1, fulfilled: true, drop: SAT });
    expect(run({ routine: routine({ slack: 0 }) })).toMatchObject({ fulfilled: false });
  });

  it("vale para qualquer dia da semana nova, e o domingo ainda é da semana que termina", () => {
    expect(run({ today: "2026-12-27" })?.week).toBe("2026-12-14");
    expect(run({ today: "2026-12-20" })?.week).toBe("2026-12-07");
  });

  it("não aparece sem rotina nem depois de a semana ser fechada, e volta na seguinte", () => {
    expect(run({ routine: emptyRoutine() })).toBeNull();
    expect(run({ routine: routine({ closedWeek: "2026-12-14" }) })).toBeNull();
    expect(run({ routine: routine({ closedWeek: "2026-12-07" }) })).not.toBeNull();
  });

  it("estudar fora do combinado conta, e o mesmo dia conta uma vez", () => {
    expect(run({ studiedOn: ["2026-12-15", "2026-12-15", "2026-12-17", "2026-12-21"], lessonsOn: [] })).toMatchObject({ studied: 2, agreed: { total: 3, studied: 0 }, lessons: 0, fulfilled: true });
  });

  it("dia combinado só conta a partir de quando entrou na rotina", () => {
    const created = routine({ days: [day(MON, "2026-12-16"), day(WED, "2026-12-16"), day(SAT, "2026-12-16")] });
    expect(run({ routine: created, studiedOn: ["2026-12-16"] })).toMatchObject({ agreed: { total: 2, studied: 1 }, drop: null });
    expect(run({ routine: routine({ days: [day(MON, TODAY)], slack: 0 }) })).toBeNull();
  });

  it("sem saber desde quando vale, diz o que houve e não acusa falta", () => {
    const hand = routine({ days: [unknown(MON), day(WED), day(SAT)] });
    expect(run({ routine: hand })).toMatchObject({ studied: 2, agreed: null, fulfilled: false, drop: null });
    expect(run({ routine: hand, studiedOn: [], lessonsOn: [] })).toBeNull();
  });

  it("propõe tirar só o dia que faltou nas duas semanas, um por vez", () => {
    expect(run({ studiedOn: ["2026-12-12", "2026-12-14", "2026-12-16"] })?.drop).toBeNull();
    expect(run({ studiedOn: ["2026-12-14"] })?.drop).toBe(SAT);
    expect(run({ routine: routine({ days: [day(MON), day(SAT, "2026-12-13")] }) })?.drop).toBeNull();
  });

  it("quem ficou semanas fora vê um resumo só, sem proposta de tirar um dia", () => {
    expect(run({ routine: routine({ closedWeek: "2026-11-02" }), studiedOn: ["2026-11-04"], lessonsOn: [] })).toEqual({
      week: "2026-12-14", weekdays: [MON, WED, SAT], studied: 0, agreed: { total: 3, studied: 0 }, lessons: 0, fulfilled: false, drop: null,
    });
  });

  it("não propõe tirar o único dia", () => {
    expect(run({ routine: routine({ days: [day(SAT)], slack: 0 }) })?.drop).toBeNull();
  });
});

describe("closeWeek", () => {
  const close = (stored: Routine, change: Parameters<typeof closeWeek>[2]) => routineSchema.parse(closeWeek(stored, "2026-12-14", change, TODAY));

  it("manter só marca a semana, sem voltar para uma anterior", () => {
    expect(close(routine(), { action: "keep" })).toEqual(routine({ closedWeek: "2026-12-14" }));
    expect(close(routine({ closedWeek: "2026-12-21" }), { action: "keep" }).closedWeek).toBe("2026-12-21");
  });

  it("tirar um dia ajusta a folga e preserva os outros", () => {
    const stored = routine({ days: [{ ...day(MON), cue: "Depois do jantar", time: "19:30" }, day(SAT)] });
    expect(close(stored, { action: "remove", weekday: SAT })).toEqual({ ...stored, days: [stored.days[0]], slack: 0, closedWeek: "2026-12-14" });
  });

  it("editar mantém os dias que ficam e cria os novos com os minutos mais usados, valendo de hoje", () => {
    const stored = routine({ days: [{ ...day(MON), cue: "Depois do jantar" }, { ...day(WED), minutes: 40 }, { ...day(SAT), minutes: 40 }] });
    expect(close(stored, { action: "edit", weekdays: [5, MON] })).toEqual({
      ...stored, days: [stored.days[0], { weekday: 5, cue: null, time: null, minutes: 40, since: TODAY }], closedWeek: "2026-12-14",
    });
  });
});

describe("stampRoutine", () => {
  it("anota hoje no dia novo ou sem data, e guarda a data de quem já estava", () => {
    const before = routine({ days: [day(MON), unknown(WED)] });
    const after = stampRoutine(before, routine({ days: [unknown(MON), unknown(WED), day(SAT, "2020-01-01")] }), TODAY);
    expect(after.days.map((d) => d.since)).toEqual([OLD, TODAY, TODAY]);
  });
});
