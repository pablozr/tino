import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Options, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { modelEffortSchema, modelNameSchema } from "@tino/core";
import type { EnginesResponse } from "@tino/core";
import { z } from "zod";
import { cleanAgentEnv } from "./clean-env.ts";

type ClaudeModels = Extract<EnginesResponse["engines"][number], { id: "claude" }>["models"];
type ModelsQuery = (args: { prompt: AsyncIterable<SDKUserMessage>; options: Options }) => { supportedModels(): Promise<unknown>; close(): void };

const listSchema = z.array(z.object({
  value: z.string(),
  resolvedModel: z.string().optional(),
  supportedEffortLevels: z.array(z.string()).optional(),
}));

const defaultModelsQuery: ModelsQuery = (args) => {
  if (process.env.VITEST) throw new Error("Teste chamou o SDK real: injete uma consulta falsa.");
  return query(args);
};

/**
 * Modelos que a CLI do Claude oferece para a conta conectada, na ordem dela. Nenhuma mensagem é enviada ao modelo.
 * Com `executable`, pergunta à CLI instalada; sem ele, à que vem com o SDK.
 */
export async function listClaudeModels(input: { executable: string | null; cwd: string; timeoutMs: number }, modelsQuery = defaultModelsQuery): Promise<ClaudeModels> {
  let endPrompt = () => {};
  const ended = new Promise<void>((resolve) => (endPrompt = resolve));
  // A entrada fica aberta e vazia: a CLI responde à consulta sem começar um turno.
  // biome-ignore lint/correctness/useYield: o gerador só segura a entrada aberta
  async function* noMessages(): AsyncGenerator<SDKUserMessage> {
    await ended;
  }
  const session = modelsQuery({
    prompt: noMessages(),
    options: {
      tools: [], settingSources: [], persistSession: false, permissionMode: "dontAsk",
      cwd: input.cwd,
      env: cleanAgentEnv(process.env).env,
      ...(input.executable ? { pathToClaudeCodeExecutable: input.executable } : {}),
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const listed = listSchema.parse(await Promise.race([
      session.supportedModels(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("A CLI do Claude não listou os modelos a tempo.")), input.timeoutMs);
      }),
    ]));
    const models = new Map<string, ClaudeModels[number]>();
    for (const { value, resolvedModel, supportedEffortLevels = [] } of listed) {
      // O apelido vira o ID da versão, para a opção dizer qual modelo responde. Variantes como "[1m]" ficam fora.
      const id = modelNameSchema.safeParse(resolvedModel ?? value);
      if (!id.success || id.data === "default" || models.has(id.data)) continue;
      models.set(id.data, { id: id.data, efforts: modelEffortSchema.options.filter((effort) => effort === "default" || supportedEffortLevels.includes(effort)) });
    }
    return [...models.values()];
  } finally {
    clearTimeout(timer);
    endPrompt();
    session.close();
  }
}
