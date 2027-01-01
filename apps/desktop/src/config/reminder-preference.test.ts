import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { createReminderPreference } from "./reminder-preference";

function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), "tino-lembrete-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "reminder.json");
}

const off = { enabled: false, time: "19:00", lastNotified: null };

it("sem arquivo, vem desligado às 19:00", () => {
  expect(createReminderPreference(tempFile()).read()).toEqual(off);
});

it.each([
  "{",
  "null",
  "{}",
  JSON.stringify({ enabled: true }),
  JSON.stringify({ enabled: "sim", time: "08:00" }),
  JSON.stringify({ enabled: true, time: "25:00" }),
])("campo ausente ou inválido (%s) vira desligado", (content) => {
  const file = tempFile();
  writeFileSync(file, content);
  expect(createReminderPreference(file).read()).toEqual(off);
});

it("um dia de aviso inválido não apaga a preferência", () => {
  const file = tempFile();
  writeFileSync(file, JSON.stringify({ enabled: true, time: "08:00", lastNotified: "ontem" }));
  expect(createReminderPreference(file).read()).toEqual({ enabled: true, time: "08:00", lastNotified: null });
});

it("salvar a preferência mantém o dia do aviso, e marcar o aviso mantém a preferência", () => {
  const file = tempFile();
  const preference = createReminderPreference(file);
  preference.save({ enabled: true, time: "08:30" });
  preference.markNotified("2027-01-01");
  preference.save({ enabled: true, time: "21:00" });
  expect(createReminderPreference(file).read()).toEqual({ enabled: true, time: "21:00", lastNotified: "2027-01-01" });
});
