import { DEFAULT_MODELS } from "@tino/agent";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { findClaudeExecutable, listCodexModels } from "./cli-models.ts";
import { createEngineCatalog } from "./engine-catalog.ts";

const opus = { id: "claude-opus-9-1" as const, efforts: ["default" as const, "high" as const] };
const gpt = { id: "gpt-9-sol", efforts: ["default" as const] };

it("mostra os modelos lidos nas CLIs, com o do chat primeiro, e aceita a preferência por eles", async () => {
  const claude = vi.fn(async () => [opus]);
  const catalog = createEngineCatalog(DEFAULT_MODELS, { claude, codex: async () => [gpt], log: () => {} });
  const [first] = await Promise.all([catalog.claudeModels(), catalog.claudeModels()]);
  expect(first).toEqual([{ id: "claude-sonnet-5-5", efforts: ["default"] }, opus]);
  expect(await catalog.codexModels()).toEqual([gpt]);
  const preference = { engineId: "claude", modelId: opus.id, effort: "high" } as const;
  expect(await catalog.catalogPreference(preference)).toEqual(preference);
  expect(await catalog.catalogPreference({ ...preference, effort: "low" })).toBeNull();
  expect(claude).toHaveBeenCalledOnce();
  await catalog.claudeModels(true);
  expect(claude).toHaveBeenCalledTimes(2);
});

it("usa a reserva sem lista e mantém a última lista boa quando a leitura falha", async () => {
  const claude = vi.fn(async () => [opus]).mockRejectedValueOnce(new Error("falha fictícia"));
  const log = vi.fn();
  const catalog = createEngineCatalog(DEFAULT_MODELS, { claude, codex: async () => [], log });
  expect((await catalog.claudeModels()).map(({ id }) => id)).toContain("claude-opus-5-5");
  expect((await catalog.codexModels()).map(({ id }) => id)).toEqual(["gpt-6.2-sol", "gpt-6.2-astra"]);
  expect(log).toHaveBeenCalledWith(expect.stringContaining("falha fictícia"));
  expect(await catalog.claudeModels(true)).toContain(opus);
  claude.mockRejectedValueOnce(new Error("outra falha"));
  expect(await catalog.claudeModels(true)).toContain(opus);
});

it("lê o model/list do Codex, sem os ocultos, e falha quando a CLI não responde", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-codex-models-"));
  const script = join(fixture.path, "codex.mjs");
  await writeFile(script, `import { createInterface } from "node:readline";
for await (const line of createInterface({ input: process.stdin })) {
  if (JSON.parse(line).id !== 2) continue;
  console.log(JSON.stringify({ method: "aviso" }));
  const efforts = [{ reasoningEffort: "low" }, { reasoningEffort: "ultra" }];
  console.log(JSON.stringify({ id: 2, result: { data: [
    { model: "gpt-9-sol", hidden: false, supportedReasoningEfforts: efforts },
    { model: "gpt-interno", hidden: true, supportedReasoningEfforts: [] },
  ] } }));
}`);
  await expect(listCodexModels(process.execPath, [script], fixture.path)).resolves.toEqual([{ id: "gpt-9-sol", efforts: ["default", "low"] }]);
  await writeFile(script, "setInterval(() => {}, 1000);");
  await expect(listCodexModels(process.execPath, [script], fixture.path, 300)).rejects.toThrow("não listou");
});

it.runIf(process.platform === "win32")("troca o shim do npm pelo claude.exe que ele chama", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-claude-shim-"));
  await writeFile(join(fixture.path, "claude.cmd"), "");
  expect(await findClaudeExecutable(fixture.path)).toBeNull();
  const bin = join(fixture.path, "node_modules", "@anthropic-ai", "claude-code", "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "claude.exe"), "");
  expect(await findClaudeExecutable(fixture.path)).toBe(join(bin, "claude.exe"));
});
