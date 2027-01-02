import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { createThemePreference } from "./theme-preference";

function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), "tino-tema-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "theme.json");
}

it("sem arquivo, abre no escuro, que é o padrão do Tino", () => {
  expect(createThemePreference(tempFile()).read()).toBe("dark");
});

it.each(["{", "null", "{}", JSON.stringify({ theme: "azul" })])("arquivo inválido (%s) abre no escuro", (content) => {
  const file = tempFile();
  writeFileSync(file, content);
  expect(createThemePreference(file).read()).toBe("dark");
});

it.each(["light", "auto", "dark"] as const)("a próxima abertura lembra a escolha %s", (theme) => {
  const file = tempFile();
  createThemePreference(file).save(theme);
  expect(createThemePreference(file).read()).toBe(theme);
});
