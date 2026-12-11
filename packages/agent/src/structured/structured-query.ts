import type { Options, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { issuesFromZod } from "@tino/core";
import type { AbortSignalLike, ModelName, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { buildStructuredOptions } from "../config/agent-options.ts";
import { classifyError } from "../errors/classify-error.ts";
import { loadPrompt, renderTemplate } from "../agents/prompt-files.ts";
import { consumeTurn } from "../run/consume-query.ts";
import type { QueryFn } from "../run/query-fn.ts";
import { createRunRecorder, newCumulative } from "../run/run-recorder.ts";
import { startDeadline } from "../run/with-deadline.ts";
import { createAsyncQueue } from "../run/async-queue.ts";

type Prompt = { name: string; text: string; version: string };

/** Tira o `#hash` e a barra final e deixa o host em minúsculas, para comparar a URL lida com a URL citada. */
export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    return url.href.replace(/\/$/, "");
  } catch {
    return raw.trim();
  }
}

const fetchInputSchema = z.object({ url: z.string() });

/**
 * Uma conversa curta com o modelo que devolve dados no schema dado. Sem ferramentas, ou só WebSearch e WebFetch com `web`.
 * Se a saída falha no schema ou em `validate`, os problemas voltam ao modelo na mesma sessão (até `repairAttempts` vezes),
 * sem refazer o contexto. `validate` recebe as URLs que o WebFetch leu com sucesso, já normalizadas.
 * Em falha, `message` descreve o problema.
 */
export async function runStructuredQuery<T, R = T>(input: {
  queryFn: QueryFn;
  schema: z.ZodType<T>;
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  system: Prompt;
  prompt: SDKUserMessage["message"]["content"];
  limits: { maxTurns: number; timeoutMs: number; maxBudgetUsd: number; repairAttempts: number };
  web: boolean;
  effort?: Options["effort"];
  validate: (value: T, seen: { fetchedUrls: ReadonlySet<string> }) => Result<R, string[]>;
  kind: RunRecord["kind"];
  signal: AbortSignalLike;
  now: () => Date;
  parentRunId: string | null;
  onRun: (record: RunRecord) => void;
}): Promise<Result<R, { kind: TutorErrorKind; message: string }>> {
  // O Claude Code valida o schema com draft-07; o draft 2020-12 (padrão do zod) é recusado antes da chamada.
  const jsonSchema = z.toJSONSchema(input.schema, { target: "draft-7" });
  const options = {
    ...buildStructuredOptions({ model: input.model, env: input.env, cwd: input.cwd, jsonSchema, maxTurns: input.limits.maxTurns, maxBudgetUsd: input.limits.maxBudgetUsd, web: input.web, effort: input.effort }),
    systemPrompt: input.system.text,
  };
  const prompts = createAsyncQueue<SDKUserMessage>();
  const push = (content: SDKUserMessage["message"]["content"]) => prompts.push({ type: "user", message: { role: "user", content }, parent_tool_use_id: null });
  push(input.prompt);
  const query = input.queryFn({ prompt: prompts, options, tools: { call: async () => ({ ok: false, code: "precondition_failed", text: "Sem ferramentas nesta chamada." }) } });
  const iter = query[Symbol.asyncIterator]();
  const cumulative = newCumulative();
  const fetchedUrls = new Set<string>();
  const pendingFetches = new Map<string, string>();

  try {
    for (let attempt = 0; ; attempt++) {
      const recorder = createRunRecorder({ kind: input.kind, model: input.model, promptVersions: { [input.system.name]: input.system.version }, now: input.now, parentRunId: input.parentRunId, cumulative });
      const fail = (kind: TutorErrorKind, message: string, outcome: RunRecord["outcome"] = "error") => {
        input.onRun(recorder.finish({ outcome, errorKind: outcome === "aborted" ? null : kind }));
        return { ok: false as const, error: { kind, message } };
      };
      const deadline = startDeadline({ ms: input.limits.timeoutMs, signal: input.signal, stop: () => void query.interrupt() });
      let turn: Awaited<ReturnType<typeof consumeTurn>>;
      try {
        turn = await consumeTurn(iter, {
          recorder,
          onMessage(message) {
            if (message.type === "assistant") {
              for (const block of message.message.content) {
                if (block.type !== "tool_use" || block.name !== "WebFetch") continue;
                const fetched = fetchInputSchema.safeParse(block.input);
                if (fetched.success) pendingFetches.set(block.id, fetched.data.url);
              }
            }
            if (message.type === "user" && Array.isArray(message.message.content)) {
              for (const block of message.message.content) {
                if (block.type !== "tool_result") continue;
                const url = pendingFetches.get(block.tool_use_id);
                if (url !== undefined && block.is_error !== true) fetchedUrls.add(normalizeUrl(url));
              }
            }
          },
          maxToolRounds: null,
          onLimit: () => {},
        });
      } finally {
        deadline.clear();
      }
      const { result, assistantError } = turn;
      if (input.signal.aborted) return fail("unknown", "Cancelado.", "aborted");
      if (deadline.timedOut()) return fail("timeout", "A chamada ao modelo passou do tempo limite.");
      if (!result) return fail("unknown", "O modelo não devolveu resultado.");
      if (result.subtype !== "success" || result.is_error) {
        const message = "errors" in result ? result.errors.join("; ") : result.result;
        return fail(classifyError({ assistantError, subtype: result.subtype, message }), message);
      }
      const parsed = input.schema.safeParse(result.structured_output);
      let problems: string[];
      if (parsed.success) {
        const checked = input.validate(parsed.data, { fetchedUrls });
        if (checked.ok) {
          input.onRun(recorder.finish({ outcome: "ok", errorKind: null }));
          return { ok: true, value: checked.value };
        }
        problems = checked.error;
      } else {
        problems = issuesFromZod(parsed.error).map((i) => (i.path ? `- ${i.path}: ${i.message}` : `- ${i.message}`));
      }
      const failed = fail("invalid", problems.join("\n"));
      if (attempt >= input.limits.repairAttempts) return failed;
      push(renderTemplate(loadPrompt("structured-repair.user").text, { problems: problems.join("\n") }));
    }
  } finally {
    prompts.close();
    query.close();
  }
}
