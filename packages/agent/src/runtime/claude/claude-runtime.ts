import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { EFFORT } from "../../config/models.config.ts";
import type { ModelRuntime, RuntimePrompt, ScopedTools } from "../model-runtime.ts";
import { buildStructuredOptions, buildToolOptions, CHAT_STREAM_OPTIONS } from "./agent-options.ts";
import { normalizeClaudeEvent } from "./normalize-event.ts";
import { defaultQueryFn } from "./query-fn.ts";
import type { QueryFn, ToolRunner } from "./query-fn.ts";

export function createClaudeToolServer(tools: ScopedTools) {
  return createSdkMcpServer({
    name: "tino",
    alwaysLoad: true,
    timeout: tools.timeoutMs,
    tools: tools.definitions.map((spec) =>
      tool(spec.name, spec.description, spec.shape, async (input) => {
        const outcome = await tools.call(spec.name, input);
        return { content: [{ type: "text" as const, text: outcome.text }], isError: !outcome.ok };
      }, { annotations: { readOnlyHint: spec.readOnly } }),
    ),
  });
}

async function* claudeMessages(messages: AsyncIterable<RuntimePrompt>): AsyncGenerator<SDKUserMessage> {
  for await (const content of messages) {
    yield { type: "user", message: { role: "user", content }, parent_tool_use_id: null };
  }
}

export function createClaudeRuntime(queryFn: QueryFn = defaultQueryFn): ModelRuntime {
  return {
    open(request) {
      const { model, env, cwd, systemPrompt } = request;
      const common = { model, env, cwd, maxTurns: request.maxRounds };
      const options = request.output === "structured"
        ? buildStructuredOptions({ ...common, web: request.web, maxBudgetUsd: request.maxCostUsd, jsonSchema: request.jsonSchema, effort: request.effort })
        : {
            ...buildToolOptions({
              ...common,
              web: request.web,
              toolServer: createClaudeToolServer(request.tools),
              toolNames: request.tools.definitions.map(({ name }) => name),
              ...(request.maxCostUsd !== undefined ? { maxBudgetUsd: request.maxCostUsd } : {}),
            }),
            ...(request.role === "session" ? { effort: EFFORT } as const : CHAT_STREAM_OPTIONS),
            ...(request.effort ? { effort: request.effort } : {}),
          };
      const tools: ToolRunner = request.output === "text"
        ? { call: request.tools.call }
        : { call: async () => ({ ok: false, code: "precondition_failed", text: "Sem ferramentas nesta chamada." }) };
      const query = queryFn({
        prompt: typeof request.messages === "string" ? request.messages : claudeMessages(request.messages),
        options: { ...options, systemPrompt },
        tools,
      });
      return {
        async *[Symbol.asyncIterator]() {
          for await (const message of query) {
            const event = normalizeClaudeEvent(message);
            if (event) yield event;
          }
        },
        interrupt: () => query.interrupt(),
        close: () => query.close(),
      };
    },
  };
}
