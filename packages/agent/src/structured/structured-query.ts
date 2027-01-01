import { z } from "zod";
import { issuesFromZod } from "@tino/core";
import type { AbortSignalLike, ModelName, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { classifyError } from "../errors/classify-error.ts";
import { loadPrompt, renderTemplate } from "../agents/prompt-files.ts";
import { consumeTurn } from "../run/consume-query.ts";
import type { ModelRuntime, RuntimeEffort, RuntimePrompt } from "../runtime/model-runtime.ts";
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
const textBlocksSchema = z.array(z.object({ text: z.string() }));

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  return (textBlocksSchema.safeParse(content).data ?? []).map(({ text }) => text).join("\n");
}

/** Redirecionamento para outro site: o WebFetch responde sem erro, mas só com este aviso. A página não foi lida. */
const isRedirectNotice = (text: string) => text.trimStart().startsWith("REDIRECT DETECTED:");

/**
 * Uma conversa curta com o modelo que devolve dados no schema dado. Sem ferramentas, ou só WebSearch e WebFetch com `web`.
 * Se a saída falha no schema ou em `validate`, os problemas voltam ao modelo na mesma sessão (até `repairAttempts` vezes),
 * sem refazer o contexto. `validate` recebe as URLs que o WebFetch leu com sucesso, já normalizadas, e o texto que cada uma devolveu.
 * Em falha, `message` descreve o problema.
 */
type StructuredQueryInput<T, R> = {
  runtime: ModelRuntime;
  schema: z.ZodType<T>;
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  system: Prompt;
  prompt: RuntimePrompt;
  limits: { maxTurns: number; timeoutMs: number; maxBudgetUsd: number; repairAttempts: number };
  web: boolean;
  effort?: RuntimeEffort;
  validate: (value: T, seen: { fetchedUrls: ReadonlySet<string>; pages: ReadonlyMap<string, string> }) => Result<R, string[]>;
  kind: RunRecord["kind"];
  signal: AbortSignalLike;
  now: () => Date;
  parentRunId: string | null;
  onRun: (record: RunRecord) => void;
};

export async function runStructuredQuery<T, R = T>(input: StructuredQueryInput<T, R>): Promise<Result<R, { kind: TutorErrorKind; message: string }>> {
  // O Claude Code valida o schema com draft-07; o draft 2020-12 (padrão do zod) é recusado antes da chamada.
  const jsonSchema = z.toJSONSchema(input.schema, { target: "draft-7" });
  const prompts = createAsyncQueue<RuntimePrompt>();
  const push = prompts.push;
  push(input.prompt);
  const query = input.runtime.open({
    output: "structured",
    role: input.kind,
    model: input.model,
    env: input.env,
    cwd: input.cwd,
    jsonSchema,
    maxRounds: input.limits.maxTurns,
    maxCostUsd: input.limits.maxBudgetUsd,
    web: input.web,
    effort: input.effort,
    systemPrompt: input.system.text,
    messages: prompts,
  });
  const iter = query[Symbol.asyncIterator]();
  const cumulative = newCumulative();
  const fetchedUrls = new Set<string>();
  const pages = new Map<string, string>();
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
            if (message.kind === "assistant") {
              for (const block of message.blocks) {
                if (block.kind !== "tool-call" || block.name !== "WebFetch") continue;
                const fetched = fetchInputSchema.safeParse(block.input);
                if (fetched.success) pendingFetches.set(block.id, fetched.data.url);
              }
            }
            if (message.kind === "tool-results") {
              for (const block of message.results) {
                const url = pendingFetches.get(block.id);
                const text = resultText(block.content);
                if (url === undefined || !block.ok || isRedirectNotice(text)) continue;
                const read = normalizeUrl(url);
                fetchedUrls.add(read);
                pages.set(read, `${pages.get(read) ?? ""}\n${text}`);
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
      if (result.kind === "error") {
        return fail(classifyError({ assistantError, subtype: result.subtype, message: result.message }), result.message);
      }
      const parsed = input.schema.safeParse(result.structured);
      let problems: string[];
      if (parsed.success) {
        const checked = input.validate(parsed.data, { fetchedUrls, pages });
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
