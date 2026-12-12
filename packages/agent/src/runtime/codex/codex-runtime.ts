import { z } from "zod";
import type { ModelRuntime, RuntimeEvent, RuntimeResult } from "../model-runtime.ts";
import { createAsyncQueue } from "../../run/async-queue.ts";

type RoundAccess = { url: string; token: string };
type CliInput = { args: string[]; prompt: string; token: string; signal: AbortSignal };
type CodexCli = (input: CliInput, onLine: (line: string) => void) => Promise<boolean>;

const tokens = z.number().int().nonnegative();
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("thread.started") }),
  z.object({ type: z.literal("turn.started") }),
  z.object({
    type: z.literal("turn.completed"),
    usage: z.object({ input_tokens: tokens, cached_input_tokens: tokens, output_tokens: tokens }),
  }),
  z.object({ type: z.literal("turn.failed") }),
  z.object({ type: z.literal("error") }),
  z.object({
    type: z.enum(["item.started", "item.updated", "item.completed"]),
    item: z.object({
      id: z.string().min(1),
      type: z.enum(["agent_message", "reasoning", "mcp_tool_call"]),
      text: z.string().optional(),
      server: z.string().optional(),
      tool: z.string().optional(),
      status: z.enum(["in_progress", "completed", "failed"]).optional(),
    }),
  }),
]);

function terminal(kind: RuntimeResult["kind"], subtype: string, usage: RuntimeResult["cumulativeUsage"]): RuntimeResult {
  return {
    kind, subtype, cumulativeUsage: usage, message: "", numTurns: 1,
    deniedTools: [], cumulativeCostUsd: null,
  };
}

export function createCodexRuntime(options: {
  model: string;
  effort: "default" | "low" | "medium" | "high";
  runCli: CodexCli;
  withRound<T>(signal: AbortSignal, run: (access: RoundAccess) => Promise<T>): Promise<T>;
}): ModelRuntime {
  return {
    open(request) {
      const controller = new AbortController();
      const events = createAsyncQueue<RuntimeEvent>();

      async function run() {
        let usage = { inputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, outputTokens: 0 };
        let failed = false;
        let ended = false;
        const tools = new Set<string>();
        try {
          if (request.role !== "chat" || request.output !== "text" || request.maxCostUsd !== undefined) {
            events.push(terminal("error", "codex_chat_only", usage));
            return;
          }
          const messages = typeof request.messages === "string"
            ? [request.messages]
            : request.messages;
          const allowed = new Set(request.tools.definitions.filter((tool) => tool.readOnly).map((tool) => tool.name));
          for await (const prompt of messages) {
            if (controller.signal.aborted) return;
            const ok = await options.withRound(controller.signal, ({ url, token }) => options.runCli({
              args: [
                "exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules",
                "--skip-git-repo-check", "--sandbox", "read-only", "--strict-config",
                "--disable", "shell_tool", "--disable", "shell_snapshot", "--disable", "view_image",
                "--disable", "hooks", "--disable", "plugins", "--disable", "multi_agent",
                "--disable", "multi_agent_v2", "--disable", "memories", "--disable", "goals",
                "-c", 'approval_policy="never"', "-c", 'web_search="disabled"',
                "-c", 'model_provider="openai"', "-c", 'forced_login_method="chatgpt"',
                "-c", 'cli_auth_credentials_store="file"',
                "-c", "project_doc_max_bytes=0", "-c", "project_root_markers=[]",
                "-c", "skills.include_instructions=false", "-c", 'shell_environment_policy.inherit="none"',
                "-c", "analytics.enabled=false",
                "-c", `mcp_servers.tino.url=${JSON.stringify(url)}`,
                "-c", 'mcp_servers.tino.bearer_token_env_var="TINO_CODEX_MCP_TOKEN"',
                "-c", "mcp_servers.tino.required=true",
                "-c", `mcp_servers.tino.enabled_tools=${JSON.stringify([...allowed])}`,
                "--model", options.model,
                ...(options.effort === "default" ? [] : ["-c", `model_reasoning_effort=${JSON.stringify(options.effort)}`]),
                "-",
              ],
              prompt: `${request.systemPrompt}\n\n${prompt}`,
              token,
              signal: controller.signal,
            }, (line) => {
              const parsed = eventSchema.safeParse(JSON.parse(line));
              if (!parsed.success || ended || failed) throw new Error("Evento Codex inesperado.");
              const event = parsed.data;
              if (event.type === "error" || event.type === "turn.failed") {
                failed = true;
                return;
              }
              if (event.type === "turn.completed") {
                ended = true;
                usage = {
                  inputTokens: Math.max(0, event.usage.input_tokens - event.usage.cached_input_tokens),
                  cacheReadInputTokens: Math.min(event.usage.input_tokens, event.usage.cached_input_tokens),
                  cacheCreationInputTokens: 0,
                  outputTokens: event.usage.output_tokens,
                };
              } else if ("item" in event) {
                const item = event.item;
                if (item.type === "agent_message" && event.type === "item.completed" && item.text) {
                  events.push({ kind: "assistant", topLevel: true, blocks: [{ kind: "text", text: item.text }] });
                }
                if (item.type !== "mcp_tool_call") return;
                if (item.server !== "tino" || !item.tool || !allowed.has(item.tool)) throw new Error("Ferramenta Codex inesperada.");
                if (!tools.has(item.id)) {
                  tools.add(item.id);
                  events.push({ kind: "assistant", topLevel: true, blocks: [{ kind: "tool-call", id: item.id, name: item.tool, input: null }] });
                }
                if (event.type === "item.completed") {
                  events.push({ kind: "tool-results", topLevel: true, results: [{ id: item.id, ok: item.status === "completed", content: null }] });
                }
              }
            }));
            if (!controller.signal.aborted) {
              events.push(ok && ended && !failed ? terminal("end", "success", usage) : terminal("error", "codex_failed", usage));
            }
            return;
          }
        } catch {
          if (!controller.signal.aborted) events.push(terminal("error", "codex_failed", usage));
        } finally {
          events.close();
        }
      }

      return {
        async *[Symbol.asyncIterator]() {
          const task = run();
          try {
            yield* events;
          } finally {
            controller.abort();
            await task;
          }
        },
        async interrupt() {
          controller.abort();
          events.close();
        },
        close() {
          controller.abort();
          events.close();
        },
      };
    },
  };
}
