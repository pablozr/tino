import { homedir } from "node:os";
import type { QueryFn } from "@tino/agent";
import { subagentPromptSchema } from "@tino/core";
import type { ModelConfig, SubagentPrompt, SubagentRecording } from "@tino/core";
import { sanitizeMessage } from "./sanitize-transcript.ts";

export const SUBAGENT_PROMPTS = subagentPromptSchema.options;
/** Rubricas que avaliam o conteúdo escrito pelos subagentes; ficam de fora quando a saída é reproduzida. */
export const SUBAGENT_RUBRICS = ["didactics", "level-fit", "discovery-fit"];

type Message = ReturnType<QueryFn> extends AsyncIterable<infer M> ? M : never;

/** Papel cujo fingerprint e modelo decidem se a chamada gravada ainda vale. */
export const roleOf = (prompt: SubagentPrompt) => (prompt === "discover-topics" ? "research" : "author");

/**
 * Envolve o `queryFn` de uma tentativa. Chamadas do autor e da pesquisa (identificadas pelo prompt de sistema) são
 * reproduzidas da gravação quando o fingerprint do papel e o modelo batem; senão vão ao vivo e ficam em `calls`.
 * O que não é subagente passa direto. Reproduzir zera custo e tokens, para o relatório mostrar só o gasto de verdade.
 */
export function withSubagentRecording(
  inner: QueryFn,
  input: { recording: SubagentRecording | null; systemPrompts: Record<SubagentPrompt, string>; fingerprints: { author: string; research: string }; models: ModelConfig },
) {
  const calls: SubagentRecording["calls"] = [];
  const replayed: string[] = [];
  const used = new Set<number>();
  const queryFn: QueryFn = (args) => {
    const prompt = SUBAGENT_PROMPTS.find((name) => args.options.systemPrompt === input.systemPrompts[name]);
    if (!prompt) return inner(args);
    const role = roleOf(prompt);
    const fingerprint = input.fingerprints[role];
    const model = input.models[role];

    const index = input.recording?.calls.findIndex((call, i) => !used.has(i) && call.prompt === prompt && call.fingerprint === fingerprint && call.model === model) ?? -1;
    const recorded = index >= 0 ? input.recording?.calls[index] : undefined;
    if (recorded) {
      used.add(index);
      calls.push(recorded);
      replayed.push(prompt);
      async function* play(): AsyncGenerator<Message> {
        for (const message of recorded?.messages ?? []) {
          yield (message["type"] === "result" ? { ...message, total_cost_usd: 0, modelUsage: {} } : message) as unknown as Message;
        }
      }
      return Object.assign(play(), { interrupt: async () => undefined, close: () => undefined });
    }

    const live = inner(args);
    const entry: SubagentRecording["calls"][number] = { prompt, fingerprint, model, messages: [] };
    calls.push(entry);
    const scrub = { vault: args.options.cwd ?? "", home: homedir() };
    async function* record(): AsyncGenerator<Message> {
      for await (const message of live) {
        const clean = sanitizeMessage(message, scrub);
        if (clean) entry.messages.push(clean);
        yield message;
      }
    }
    return Object.assign(record(), { interrupt: () => live.interrupt(), close: () => live.close() });
  };
  return { queryFn, calls, replayed };
}
