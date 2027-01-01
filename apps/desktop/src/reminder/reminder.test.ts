import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { createReminderPreference } from "../config/reminder-preference";
import { createReminder } from "./reminder";
import type { readRoutineDays, readStudyState } from "./study-state";

type ReminderPreference = ReturnType<ReturnType<typeof createReminderPreference>["read"]>;
type StudyState = NonNullable<Awaited<ReturnType<typeof readStudyState>>>;
type RoutineDays = Awaited<ReturnType<typeof readRoutineDays>>;

function setup(options: { preference?: Partial<ReminderPreference>; study?: () => Promise<StudyState | null>; routine?: () => Promise<RoutineDays>; language?: "pt" | "en"; markFails?: boolean } = {}) {
  const stored: ReminderPreference = { enabled: true, time: "19:00", lastNotified: null, ...options.preference };
  const clock = { now: new Date(2027, 0, 2, 19, 0) };
  const notify = vi.fn((_notice: { title: string; content: string }, _onClick: () => void) => {});
  const study = vi.fn(options.study ?? (async () => ({ pending: 7, minutes: 5, lesson: false, studiedToday: false })));
  const routine = vi.fn(options.routine ?? (async () => []));
  const open = vi.fn();
  const reminder = createReminder({
    preference: {
      read: () => ({ ...stored }),
      markNotified: (day) => {
        if (options.markFails) throw new Error("disco cheio");
        stored.lastNotified = day;
      },
    },
    routine, study, notify, open,
    language: () => options.language ?? "pt",
    now: () => clock.now,
  });
  return { reminder, notify, routine, study, open, stored, clock };
}

it("avisa, guarda o dia e abre a tela Hoje no clique", async () => {
  const { reminder, notify, open, stored } = setup();
  await reminder.tick();
  expect(notify.mock.calls[0]![0]).toEqual({ title: "Hora de relembrar", content: "7 cartões esperam por você, uns 5 minutos." });
  expect(stored.lastNotified).toBe("2027-01-02");
  expect(open).not.toHaveBeenCalled();
  notify.mock.calls[0]![1]();
  expect(open).toHaveBeenCalledOnce();
});

it.each([
  ["pt", 1, "1 cartão espera por você, cerca de 1 minuto."],
  ["en", 1, "1 card is waiting for you, about 1 minute."],
  ["en", 7, "7 cards are waiting for you, about 7 minutes."],
] as const)("texto em %s com %i", async (language, count, content) => {
  const { reminder, notify } = setup({ language, study: async () => ({ pending: count, minutes: count, lesson: false, studiedToday: false }) });
  await reminder.tick();
  expect(notify.mock.calls[0]![0].content).toBe(content);
});

it("não repete no mesmo dia e volta no dia seguinte, mesmo sem conseguir gravar", async () => {
  const { reminder, notify, clock } = setup({ markFails: true });
  await reminder.tick();
  await reminder.tick();
  expect(notify).toHaveBeenCalledTimes(1);
  clock.now = new Date(2027, 0, 3, 19, 0);
  await reminder.tick();
  expect(notify).toHaveBeenCalledTimes(2);
});

it("desligado ou antes da hora, nem consulta o servidor", async () => {
  const off = setup({ preference: { enabled: false } });
  await off.reminder.tick();
  const early = setup({ preference: { time: "20:00" } });
  await early.reminder.tick();
  expect(off.study).not.toHaveBeenCalled();
  expect(off.routine).not.toHaveBeenCalled();
  expect(early.study).not.toHaveBeenCalled();
});

it("servidor sem resposta fica quieto e tenta no próximo ciclo; falha não derruba", async () => {
  const study = vi.fn()
    .mockResolvedValueOnce(null)
    .mockRejectedValueOnce(new Error("falha"))
    .mockResolvedValue({ pending: 2, minutes: 2, lesson: false, studiedToday: false });
  const { reminder, notify } = setup({ study });
  await reminder.tick();
  await expect(reminder.tick()).resolves.toBeUndefined();
  expect(notify).not.toHaveBeenCalled();
  await reminder.tick();
  expect(notify).toHaveBeenCalledOnce();
});

it("ciclos sobrepostos avisam uma vez só, e desligar durante a consulta vale", async () => {
  const pending = Promise.withResolvers<StudyState>();
  const { reminder, notify, study, stored } = setup({ study: () => pending.promise });
  const first = reminder.tick();
  await reminder.tick();
  expect(study).toHaveBeenCalledOnce();
  stored.enabled = false;
  pending.resolve({ pending: 2, minutes: 2, lesson: false, studiedToday: false });
  await first;
  expect(notify).not.toHaveBeenCalled();
});

it("o laço confere a cada minuto até ser parado", async () => {
  vi.useFakeTimers();
  onTestFinished(() => { vi.useRealTimers(); });
  const { reminder, study } = setup({ study: async () => null });
  const stop = reminder.start();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(study).toHaveBeenCalledTimes(2);
  stop();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(study).toHaveBeenCalledTimes(2);
});

it("sem rotina, só a aula à espera não avisa", async () => {
  const { reminder, notify } = setup({ study: async () => ({ pending: 0, minutes: 0, lesson: true, studiedToday: false }) });
  await reminder.tick();
  expect(notify).not.toHaveBeenCalled();
});

describe("com rotina", () => {
  // 02/01/2027 é sábado (6).
  const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute);

  it("a hora do dia manda, não a da preferência", async () => {
    const { reminder, notify, study, clock } = setup({ preference: { time: "08:00" }, routine: async () => [{ weekday: 6, time: "20:30" }] });
    clock.now = at(2, 20, 29);
    await reminder.tick();
    expect(study).not.toHaveBeenCalled();
    clock.now = at(2, 20, 30);
    await reminder.tick();
    expect(notify).toHaveBeenCalledOnce();
  });

  it.each([
    ["dia sem horário", [{ weekday: 6, time: null }]],
    ["dia livre", [{ weekday: 1, time: "08:00" }]],
  ])("%s não avisa nem consulta o estudo", async (_name, days) => {
    const { reminder, notify, study, clock } = setup({ routine: async () => days });
    clock.now = at(2, 23, 59);
    await reminder.tick();
    expect(study).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("dia já feito não avisa", async () => {
    const { reminder, notify } = setup({
      routine: async () => [{ weekday: 6, time: "19:00" }],
      study: async () => ({ pending: 3, minutes: 3, lesson: true, studiedToday: true }),
    });
    await reminder.tick();
    expect(notify).not.toHaveBeenCalled();
  });

  it.each([
    ["pt", { title: "Hora de estudar", content: "Hoje é dia de estudo. A próxima aula espera por você." }],
    ["en", { title: "Time to study", content: "Today is a study day. Your next lesson is waiting for you." }],
  ] as const)("sem cartões, avisa da aula em %s", async (language, text) => {
    const { reminder, notify } = setup({
      language,
      routine: async () => [{ weekday: 6, time: "19:00" }],
      study: async () => ({ pending: 0, minutes: 0, lesson: true, studiedToday: false }),
    });
    await reminder.tick();
    expect(notify.mock.calls[0]![0]).toEqual(text);
  });

  it("sem cartões nem aula, não avisa", async () => {
    const { reminder, notify } = setup({
      routine: async () => [{ weekday: 6, time: "19:00" }],
      study: async () => ({ pending: 0, minutes: 0, lesson: false, studiedToday: false }),
    });
    await reminder.tick();
    expect(notify).not.toHaveBeenCalled();
  });

  it("a mudança da rotina vale no ciclo seguinte, sem reiniciar", async () => {
    let days = [{ weekday: 6, time: "21:00" }];
    const { reminder, notify } = setup({ routine: async () => days });
    await reminder.tick();
    expect(notify).not.toHaveBeenCalled();
    days = [{ weekday: 6, time: "18:00" }];
    await reminder.tick();
    expect(notify).toHaveBeenCalledOnce();
  });

  it("rotina que não pôde ser lida: fica quieto e tenta no próximo ciclo", async () => {
    const routine = vi.fn().mockRejectedValueOnce(new Error("fora do ar")).mockResolvedValue([{ weekday: 6, time: "19:00" }]);
    const { reminder, notify, study } = setup({ routine });
    await reminder.tick();
    expect(study).not.toHaveBeenCalled();
    await reminder.tick();
    expect(notify).toHaveBeenCalledOnce();
  });

  it("computador que dormiu no horário avisa ao acordar no mesmo dia, mas não depois da meia-noite", async () => {
    const routine = async () => [{ weekday: 6, time: "19:30" }];
    const sameDay = setup({ routine });
    sameDay.clock.now = at(2, 23, 10);
    await sameDay.reminder.tick();
    expect(sameDay.notify).toHaveBeenCalledOnce();
    const nextDay = setup({ routine });
    nextDay.clock.now = at(3, 0, 10);
    await nextDay.reminder.tick();
    expect(nextDay.notify).not.toHaveBeenCalled();
  });

  it("virada da meia-noite durante a consulta não avisa com os dados de ontem", async () => {
    const pending = Promise.withResolvers<StudyState>();
    const { reminder, notify, study, clock } = setup({ routine: async () => [{ weekday: 6, time: "00:00" }, { weekday: 0, time: "00:00" }], study: () => pending.promise });
    clock.now = at(2, 23, 59);
    const tick = reminder.tick();
    await vi.waitFor(() => expect(study).toHaveBeenCalledOnce());
    clock.now = at(3, 0, 0);
    pending.resolve({ pending: 2, minutes: 2, lesson: false, studiedToday: false });
    await tick;
    expect(notify).not.toHaveBeenCalled();
  });

  describe("fuso e horário de verão", () => {
    function inZone(zone: string) {
      const before = process.env.TZ;
      process.env.TZ = zone;
      onTestFinished(() => {
        if (before === undefined) delete process.env.TZ;
        else process.env.TZ = before;
      });
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    }

    it("o dia da semana e a hora são os do fuso local", async () => {
      inZone("America/Sao_Paulo");
      const { reminder, notify, clock } = setup({ routine: async () => [{ weekday: 6, time: "22:00" }] });
      // Domingo 01:00 em UTC ainda é sábado 22:00 em São Paulo.
      clock.now = new Date("2027-01-03T01:00:00Z");
      await reminder.tick();
      expect(notify).toHaveBeenCalledOnce();
    });

    it("hora pulada pelo horário de verão avisa logo depois do salto", async () => {
      inZone("America/New_York");
      const { reminder, notify, clock } = setup({ routine: async () => [{ weekday: 0, time: "02:30" }] });
      clock.now = new Date("2027-03-14T06:59:00Z"); // 01:59
      await reminder.tick();
      expect(notify).not.toHaveBeenCalled();
      clock.now = new Date("2027-03-14T07:00:00Z"); // 03:00
      await reminder.tick();
      expect(notify).toHaveBeenCalledOnce();
    });

    it("hora repetida na volta do horário de verão avisa uma vez só", async () => {
      inZone("America/New_York");
      const { reminder, notify, clock } = setup({ routine: async () => [{ weekday: 0, time: "01:30" }] });
      for (const utc of ["2027-11-07T05:30:00Z", "2027-11-07T06:30:00Z"]) {
        clock.now = new Date(utc);
        await reminder.tick();
      }
      expect(notify).toHaveBeenCalledOnce();
    });
  });
});
