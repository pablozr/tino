import { expect, it, vi } from "vitest";
import { createCliUpdates } from "./cli-updates.ts";

/** CLIs falsas: `update` leva o Claude à versão de `afterUpdate`. O Codex já está em dia. */
function fakeClis({ afterUpdate = "2.1.10", code = 0 } = {}) {
  let claude = "2.1.9";
  const runEngine = vi.fn(async (engineId: "claude" | "codex", args: string[]) => {
    if (args[0] === "update") {
      claude = afterUpdate;
      return { code, stdout: "", stderr: "" };
    }
    return { code: 0, stdout: engineId === "claude" ? `${claude} (Claude Code)` : "codex-cli 0.180.0", stderr: "" };
  });
  const fetchLatest = vi.fn(async (engineId: "claude" | "codex") => (engineId === "claude" ? "2.1.10" : "0.180.0"));
  const updateCalls = () => runEngine.mock.calls.filter(([, args]) => args[0] === "update").length;
  return { updates: createCliUpdates(() => {}, { fetchLatest, runEngine }), fetchLatest, runEngine, updateCalls };
}
const claudeUpdate = { engineId: "claude", installed: "2.1.9", latest: "2.1.10" };

it("oferece só a CLI atrasada, comparando a versão por número, e não atualiza sozinha", async () => {
  const { updates, updateCalls } = fakeClis();
  expect(await updates.list()).toEqual([claudeUpdate]);
  expect(updateCalls()).toBe(0);
});

it("atualiza uma vez para pedidos simultâneos e deixa de oferecer", async () => {
  const { updates, updateCalls } = fakeClis();
  expect(await Promise.all([updates.update("claude"), updates.update("claude")])).toEqual([true, true]);
  expect(updateCalls()).toBe(1);
  expect(await updates.list()).toEqual([]);
});

it("falha do update é informada e a oferta continua", async () => {
  const { updates } = fakeClis({ afterUpdate: "2.1.9", code: 1 });
  expect(await updates.update("claude")).toBe(false);
  expect(await updates.list()).toEqual([claudeUpdate]);
});

it("update que termina bem sem mudar a versão, como no canal stable, não é oferecido de novo", async () => {
  const { updates } = fakeClis({ afterUpdate: "2.1.9" });
  expect(await updates.update("claude")).toBe(true);
  expect(await updates.list()).toEqual([]);
});

it("sem CLI ou sem rede, não oferece nada", async () => {
  const { updates, fetchLatest, runEngine } = fakeClis();
  fetchLatest.mockRejectedValueOnce(new Error("offline"));
  expect(await updates.list()).toEqual([]);
  runEngine.mockResolvedValue(undefined as never);
  expect(await updates.list()).toEqual([]);
});
