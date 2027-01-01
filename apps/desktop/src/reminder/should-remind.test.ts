import { expect, it } from "vitest";
import { shouldRemind } from "./should-remind";

const base = { enabled: true, time: "19:00", now: new Date(2027, 0, 2, 19, 0), lastNotified: null as string | null, waiting: true, studiedToday: false };

it.each([
  ["na hora escolhida", {}, true],
  ["depois do horário (app aberto tarde ou computador acordando)", { now: new Date(2027, 0, 2, 23, 59) }, true],
  ["um minuto antes", { now: new Date(2027, 0, 2, 18, 59) }, false],
  ["desligado", { enabled: false }, false],
  ["nada à espera", { waiting: false }, false],
  ["já estudou hoje", { studiedToday: true }, false],
  ["já avisou hoje", { lastNotified: "2027-01-02" }, false],
  ["avisou hoje e o horário mudou para mais cedo", { lastNotified: "2027-01-02", time: "08:00" }, false],
  ["avisou hoje e o relógio voltou", { lastNotified: "2027-01-02", now: new Date(2027, 0, 2, 19, 0) }, false],
  ["virou o dia", { lastNotified: "2027-01-01" }, true],
  ["virou o dia, antes do horário", { lastNotified: "2027-01-01", now: new Date(2027, 0, 2, 0, 1) }, false],
] as const)("%s", (_name, change, expected) => {
  expect(shouldRemind({ ...base, ...change })).toBe(expected);
});
