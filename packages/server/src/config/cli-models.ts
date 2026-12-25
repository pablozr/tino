import { listClaudeModels } from "@tino/agent";
import { modelEffortSchema } from "@tino/core";
import type { EnginesResponse } from "@tino/core";
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import { findOnPath } from "./provider-login-status.ts";

type CodexModels = Extract<EnginesResponse["engines"][number], { id: "codex" }>["models"];
const TIMEOUT_MS = 8_000;

const modelListSchema = z.object({
  id: z.literal(2),
  result: z.object({
    data: z.array(z.object({
      model: z.string().min(1),
      hidden: z.boolean(),
      supportedReasoningEfforts: z.array(z.object({ reasoningEffort: z.string() })),
    })),
  }),
});

/** O executável do Claude instalado. O SDK não abre o shim `.cmd` do npm, então usa o binário que o shim chama. */
export async function findClaudeExecutable(path: string | undefined): Promise<string | null> {
  const found = await findOnPath("claude", path);
  if (!found || !/\.(cmd|bat)$/i.test(found)) return found;
  const native = join(dirname(found), "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
  return (await stat(native).catch(() => null))?.isFile() ? native : null;
}

/** Lê os modelos nas CLIs instaladas, as mesmas que a pessoa atualiza e em que entra com a assinatura. */
export function cliModelReaders(input: { cwd: string; resolveCodexHome: () => Promise<string | null> }) {
  return {
    claude: async () => listClaudeModels({ executable: await findClaudeExecutable(process.env.PATH), cwd: input.cwd, timeoutMs: TIMEOUT_MS }),
    codex: async () => {
      const [executable, home] = await Promise.all([findOnPath("codex", process.env.PATH, true), input.resolveCodexHome()]);
      return executable && home ? listCodexModels(executable, ["app-server"], home) : [];
    },
  };
}

/** `model/list` do app-server do Codex, no perfil que a conversa usa. */
export async function listCodexModels(executable: string, args: string[], codexHome: string, timeout = TIMEOUT_MS): Promise<CodexModels> {
  // Como na consulta de login: preserva locais de instalação e não encaminha chaves ou tokens.
  const allowed = /^(PATH|PATHEXT|SYSTEMROOT|USERPROFILE|HOME|LOCALAPPDATA|APPDATA|TEMP|TMP)$/i;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.test(key)));
  const child = spawn(executable, args, { cwd: codexHome, env: { ...env, CODEX_HOME: codexHome }, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  child.on("error", () => {});
  child.stdin.on("error", () => {});
  const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  try {
    for (const message of [
      { id: 1, method: "initialize", params: { clientInfo: { name: "tino", version: "0.1" } } },
      { method: "initialized" },
      { id: 2, method: "model/list", params: { limit: 100 } },
    ]) child.stdin.write(`${JSON.stringify(message)}\n`);
    for await (const line of lines) {
      const message: unknown = JSON.parse(line);
      if (!z.object({ id: z.literal(2) }).safeParse(message).success) continue;
      return modelListSchema.parse(message).result.data.filter(({ hidden }) => !hidden).map(({ model, supportedReasoningEfforts }) => ({
        id: model,
        efforts: modelEffortSchema.options.filter((effort) => effort === "default" || supportedReasoningEfforts.some(({ reasoningEffort }) => reasoningEffort === effort)),
      }));
    }
    throw new Error("O Codex não listou os modelos.");
  } finally {
    clearTimeout(timer);
    lines.close();
    child.kill("SIGKILL");
    await closed;
  }
}
