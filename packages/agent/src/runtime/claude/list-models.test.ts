import { expect, it, vi } from "vitest";
import { listClaudeModels } from "./list-models.ts";

const input = { executable: "C:\\bin\\claude.exe", cwd: "C:\\estudos", timeoutMs: 1_000 };

it("troca apelidos pelo ID da versão, junta repetidos e só oferece os esforços que a CLI informa", async () => {
  const close = vi.fn();
  const modelsQuery = vi.fn(() => ({
    close,
    supportedModels: async () => [
      { value: "default", resolvedModel: "claude-opus-9-1", supportedEffortLevels: ["low", "medium", "high", "max"] },
      { value: "opus", resolvedModel: "claude-opus-9-1", supportedEffortLevels: ["low", "medium", "high", "max"] },
      { value: "opus[1m]", resolvedModel: "claude-opus-9-1[1m]" },
      { value: "claude-haiku-4-5-20251001" },
    ],
  }));
  await expect(listClaudeModels(input, modelsQuery)).resolves.toEqual([
    { id: "claude-opus-9-1", efforts: ["default", "low", "medium", "high"] },
    { id: "claude-haiku-4-5-20251001", efforts: ["default"] },
  ]);
  expect(modelsQuery).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ pathToClaudeCodeExecutable: input.executable, tools: [], settingSources: [] }) }));
  expect(close).toHaveBeenCalledOnce();
});

it("desiste e fecha a CLI quando ela não responde", async () => {
  const close = vi.fn();
  const silent = () => ({ close, supportedModels: () => new Promise<never>(() => {}) });
  await expect(listClaudeModels({ ...input, timeoutMs: 10 }, silent)).rejects.toThrow("a tempo");
  expect(close).toHaveBeenCalledOnce();
});
