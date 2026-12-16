import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageBoxOptions } from "electron";
import { expect, it, onTestFinished } from "vitest";
import { answerRendererWarning, rendererSmokeDirectory } from "./renderer-smoke";

it("só liga o ensaio da tela caída com a pasta temporária e a variável do ensaio", () => {
  expect(rendererSmokeDirectory(undefined, { TINO_RENDERER_SMOKE: "1" })).toBeUndefined();
  expect(rendererSmokeDirectory("C:/temp/tino-smoke", {})).toBeUndefined();
  expect(rendererSmokeDirectory("C:/temp/tino-smoke", { TINO_RENDERER_SMOKE: "0" })).toBeUndefined();
  expect(rendererSmokeDirectory("C:/temp/tino-smoke", { TINO_RENDERER_SMOKE: "1" })).toBe("C:/temp/tino-smoke");
});

it("registra os avisos e escolhe Recarregar nas três primeiras vezes e Fechar na última", () => {
  const dir = mkdtempSync(join(tmpdir(), "tino-renderer-smoke-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const options: MessageBoxOptions = {
    type: "warning", title: "Tino", message: "A tela do Tino parou de funcionar.",
    detail: "Você pode recarregar a tela ou fechar o Tino. Alterações não salvas podem ser perdidas.",
    buttons: ["Recarregar", "Fechar"], defaultId: 0, cancelId: 1,
  };
  expect(answerRendererWarning(dir, options)).toEqual({ response: 0 });
  expect(answerRendererWarning(dir, { ...options, message: "A tela do Tino não está respondendo." })).toEqual({ response: 0 });
  expect(answerRendererWarning(dir, { ...options, buttons: ["Reload", "Close"] })).toEqual({ response: 0 });
  expect(answerRendererWarning(dir, { ...options, buttons: ["Reload", "Close"] })).toEqual({ response: 1 });
  expect(() => answerRendererWarning(dir, options)).toThrow("Aviso de tela caída inesperado no ensaio.");
  const lines = readFileSync(join(dir, "renderer-warnings.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  expect(lines).toEqual([
    { options, response: 0 },
    { options: { ...options, message: "A tela do Tino não está respondendo." }, response: 0 },
    { options: { ...options, buttons: ["Reload", "Close"] }, response: 0 },
    { options: { ...options, buttons: ["Reload", "Close"] }, response: 1 },
  ]);
});
