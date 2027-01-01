import { expect, it, onTestFinished, vi } from "vitest";
import type { createReminderPreference } from "../config/reminder-preference";
import { createReminder } from "./reminder";
import type { readStudyState } from "./study-state";

type ReminderPreference = ReturnType<ReturnType<typeof createReminderPreference>["read"]>;
type StudyState = NonNullable<Awaited<ReturnType<typeof readStudyState>>>;

function setup(options: { preference?: Partial<ReminderPreference>; study?: () => Promise<StudyState | null>; language?: "pt" | "en"; markFails?: boolean } = {}) {
  const stored: ReminderPreference = { enabled: true, time: "19:00", lastNotified: null, ...options.preference };
  const clock = { now: new Date(2027, 0, 2, 19, 0) };
  const notify = vi.fn((_notice: { title: string; content: string }, _onClick: () => void) => {});
  const study = vi.fn(options.study ?? (async () => ({ pending: 7, minutes: 5, studiedToday: false })));
  const open = vi.fn();
  const reminder = createReminder({
    preference: {
      read: () => ({ ...stored }),
      markNotified: (day) => {
        if (options.markFails) throw new Error("disco cheio");
        stored.lastNotified = day;
      },
    },
    study, notify, open,
    language: () => options.language ?? "pt",
    now: () => clock.now,
  });
  return { reminder, notify, study, open, stored, clock };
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
  const { reminder, notify } = setup({ language, study: async () => ({ pending: count, minutes: count, studiedToday: false }) });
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
  expect(early.study).not.toHaveBeenCalled();
});

it("servidor sem resposta fica quieto e tenta no próximo ciclo; falha não derruba", async () => {
  const study = vi.fn()
    .mockResolvedValueOnce(null)
    .mockRejectedValueOnce(new Error("falha"))
    .mockResolvedValue({ pending: 2, minutes: 2, studiedToday: false });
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
  pending.resolve({ pending: 2, minutes: 2, studiedToday: false });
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
