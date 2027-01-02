import type { QueryFn } from "@tino/agent";

type Step = { text: string } | { fetched: string } | { tool: string; input: unknown } | { result: string; structured?: unknown; apiError?: string };
type FakeMessage = ReturnType<QueryFn> extends AsyncIterable<infer M> ? M : never;

const sdk = (message: object) => message as unknown as FakeMessage;
const success = (structured?: unknown) =>
  sdk({
    type: "result",
    subtype: "success",
    is_error: false,
    result: "",
    ...(structured !== undefined ? { structured_output: structured } : {}),
    num_turns: 1,
    total_cost_usd: 0.01,
    modelUsage: { "claude-test": { inputTokens: 1, outputTokens: 1, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } },
    permission_denials: [],
  });

/** queryFn falso: cada chamada consome um roteiro; em conversa, cada mensagem do aluno consome um. Nunca toca o SDK real. */
export function createFakeQueryFn(scripts: Step[][]): QueryFn {
  return ({ prompt, tools }) => {
    async function* play(steps: Step[]): AsyncGenerator<FakeMessage> {
      let finished = false;
      yield sdk({ type: "system", subtype: "init", apiKeySource: "none", model: "claude-test" });
      for (const [i, step] of steps.entries()) {
        if ("text" in step) {
          yield sdk({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "text", text: step.text }] } });
        } else if ("fetched" in step) {
          const id = `toolu_${i}`;
          yield sdk({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id, name: "WebFetch", input: { url: step.fetched } }] } });
          yield sdk({ type: "user", parent_tool_use_id: null, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "página" }] } });
        } else if ("tool" in step) {
          const id = `toolu_${i}`;
          yield sdk({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id, name: `mcp__tino__${step.tool}`, input: step.input }] } });
          const outcome = await tools.call(step.tool, step.input);
          yield sdk({ type: "user", parent_tool_use_id: null, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: outcome.text }] } });
        } else {
          if (step.apiError) {
            yield sdk({ type: "assistant", error: "unknown", parent_tool_use_id: null, message: { content: [{ type: "text", text: step.apiError }] } });
            yield sdk({ ...success(), is_error: true, result: step.apiError });
          } else {
            yield step.result === "success" ? success(step.structured) : sdk({ type: "result", subtype: step.result, is_error: true, errors: ["falha simulada"], num_turns: 1, total_cost_usd: 0, modelUsage: {}, permission_denials: [] });
          }
          finished = true;
        }
      }
      if (!finished) yield success();
    }
    async function* run(): AsyncGenerator<FakeMessage> {
      if (typeof prompt === "string") {
        yield* play(scripts.shift() ?? []);
        return;
      }
      for await (const _message of prompt) yield* play(scripts.shift() ?? []);
    }
    const generator = run();
    return { [Symbol.asyncIterator]: () => generator, interrupt: async () => {}, close: () => void generator.return(undefined) };
  };
}
