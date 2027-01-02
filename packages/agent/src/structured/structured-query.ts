import { z } from "zod";
import { issuesFromZod } from "@tino/core";
import type { AbortSignalLike, Issue, ModelName, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { classifyError } from "../errors/classify-error.ts";
import { loadPrompt, renderTemplate } from "../agents/prompt-files.ts";
import { consumeTurn } from "../run/consume-query.ts";
import type { ModelRuntime, RuntimeEffort, RuntimePrompt, WebLimits } from "../runtime/model-runtime.ts";
import { createRunRecorder, newCumulative } from "../run/run-recorder.ts";
import { startDeadline } from "../run/with-deadline.ts";
import { createAsyncQueue } from "../run/async-queue.ts";
import { applyPatch, patchFields, patchSchema } from "./field-patch.ts";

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

/** Redirecionamento para outro site e página que não existe: o WebFetch responde sem erro, mas só com este aviso. A página não foi lida. */
const isUnreadNotice = (text: string) => /^\s*(REDIRECT DETECTED:|The server returned HTTP [45]\d\d)/.test(text);

/** Partes do teto de custo da chamada e do prazo do reparo reservadas à correção por campo; o que sobra do prazo fica para o reenvio inteiro. */
const PATCH_BUDGET_SHARE = 0.15;
const PATCH_TIME_SHARE = 1 / 3;

/** O que o Claude Code entrega quando o modelo escreveu um JSON quebrado: só o começo do texto, sem nada a aproveitar. */
const unparsedInputSchema = z.object({ __unparsedToolInput: z.unknown() });

const TIMED_OUT = "A chamada ao modelo passou do tempo limite.";

const problemLine = (problem: string | Issue) => (typeof problem === "string" ? problem : problem.path ? `- ${problem.path}: ${problem.message}` : `- ${problem.message}`);

/** O que `validate` sabe da pesquisa. `lastAttempt`: não há mais conserto a pedir, e recusar perde a resposta. */
type Seen = { fetchedUrls: ReadonlySet<string>; pages: ReadonlyMap<string, string>; lastAttempt: boolean };

/**
 * Uma conversa curta com o modelo que devolve dados no schema dado. Sem ferramentas, ou só WebSearch e WebFetch com `web`.
 * Se a saída falha no schema ou em `validate`, os problemas voltam ao modelo na mesma sessão (até `repairAttempts` vezes),
 * sem refazer o contexto. `validate` recebe as URLs que o WebFetch leu com sucesso, já normalizadas, e o texto que cada uma devolveu.
 * Com `patch`, o primeiro reparo pede antes só os campos apontados, numa chamada à parte, porque o schema de saída é fixo por
 * conversa. O resultado passa pela mesma validação; se não servir, vale o reenvio inteiro na conversa original.
 * No fim do prazo, a última saída que o modelo enviou ainda vale: passa pela mesma validação e, com `patch`, pela correção por campo.
 * `advise` aponta defeitos que valem uma correção por campo, mas não perder a resposta: se ela não servir, a resposta fica como veio.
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
  limits: { maxTurns: number; timeoutMs: number; repairTimeoutMs: number; maxBudgetUsd: number; repairAttempts: number };
  web: boolean | WebLimits;
  effort?: RuntimeEffort;
  validate: (value: T, seen: Seen) => Result<R, (string | Issue)[]>;
  advise?: (value: T) => Issue[];
  patch?: boolean;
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
    maxCostUsd: input.limits.maxBudgetUsd * (input.patch ? 1 - PATCH_BUDGET_SHARE : 1),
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
    let timeoutMs = input.limits.timeoutMs;
    for (let attempt = 0; ; attempt++) {
      const recorder = createRunRecorder({ kind: input.kind, model: input.model, promptVersions: { [input.system.name]: input.system.version }, now: input.now, parentRunId: input.parentRunId, cumulative });
      const fail = (kind: TutorErrorKind, message: string, outcome: RunRecord["outcome"] = "error") => {
        input.onRun(recorder.finish({ outcome, errorKind: outcome === "aborted" ? null : kind }));
        return { ok: false as const, error: { kind, message } };
      };
      const deadline = startDeadline({ ms: timeoutMs, signal: input.signal, stop: () => void query.interrupt() });
      // O Claude Code recusa a saída fora do formato e o modelo a refaz inteira: o prazo pode vencer com um rascunho quase pronto.
      let lastDraft: unknown;
      let turn: Awaited<ReturnType<typeof consumeTurn>>;
      try {
        turn = await consumeTurn(iter, {
          recorder,
          onMessage(message) {
            if (message.kind === "assistant") {
              for (const block of message.blocks) {
                if (block.kind !== "tool-call") continue;
                if (block.name === "StructuredOutput" && !unparsedInputSchema.safeParse(block.input).success) lastDraft = block.input;
                if (block.name !== "WebFetch") continue;
                const fetched = fetchInputSchema.safeParse(block.input);
                if (fetched.success) pendingFetches.set(block.id, fetched.data.url);
              }
            }
            if (message.kind === "tool-results") {
              for (const block of message.results) {
                const url = pendingFetches.get(block.id);
                const text = resultText(block.content);
                if (url === undefined || !block.ok || isUnreadNotice(text)) continue;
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
      const timedOut = deadline.timedOut();
      if (timedOut && lastDraft === undefined) return fail("timeout", TIMED_OUT);
      if (!timedOut && !result) return fail("unknown", "O modelo não devolveu resultado.");
      if (!timedOut && result?.kind === "error") {
        return fail(classifyError({ assistantError, subtype: result.subtype, message: result.message }), result.message);
      }
      const draft = result?.kind === "end" ? result.structured : lastDraft;
      const parsed = input.schema.safeParse(draft);
      let problems: (string | Issue)[];
      if (parsed.success) {
        const checked = input.validate(parsed.data, { fetchedUrls, pages, lastAttempt: timedOut || attempt >= input.limits.repairAttempts });
        const advice = input.advise?.(parsed.data) ?? [];
        if (checked.ok) {
          input.onRun(recorder.finish(timedOut ? { outcome: "error", errorKind: "timeout" } : { outcome: "ok", errorKind: null }));
          if (advice.length > 0 && input.patch && attempt === 0) {
            const patched = await patchDraft(input, draft, advice, { fetchedUrls, pages, lastAttempt: false });
            if (patched && (patched.ok || input.signal.aborted)) return patched;
          }
          if (advice.length > 0) console.warn(`${input.kind}: resposta aceita com ressalva em ${advice.map(({ path }) => path).join(", ")}`);
          return { ok: true, value: checked.value };
        }
        problems = [...checked.error, ...advice];
      } else {
        problems = issuesFromZod(parsed.error);
      }
      const lines = problems.map(problemLine).join("\n");
      const failed = timedOut ? fail("timeout", TIMED_OUT) : fail("invalid", lines);
      if (attempt >= input.limits.repairAttempts) return failed;
      timeoutMs = input.limits.repairTimeoutMs;
      if (input.patch && attempt === 0) {
        const startedAt = performance.now();
        const patched = await patchDraft(input, draft, problems, { fetchedUrls, pages, lastAttempt: false });
        if (patched?.ok || input.signal.aborted) return patched ?? failed;
        timeoutMs -= performance.now() - startedAt;
      }
      if (timedOut) return failed;
      push(renderTemplate(loadPrompt("structured-repair.user").text, { problems: lines }));
    }
  } finally {
    prompts.close();
    query.close();
  }
}

/** Pede só os campos com problema e devolve o rascunho inteiro já validado. Null quando os problemas não cabem em campos. */
async function patchDraft<T, R>(input: StructuredQueryInput<T, R>, draft: unknown, problems: (string | Issue)[], seen: Seen) {
  const fields = patchFields(input.schema, draft, problems.map((problem) => (typeof problem === "string" ? { message: problem } : problem)));
  if (!fields) return null;
  const user = loadPrompt("structured-patch.user");
  const text = renderTemplate(user.text, {
    draft: JSON.stringify(draft),
    fields: fields.map(({ key, messages }) => `- ${key}: ${messages.join("; ")}`).join("\n"),
  });
  const merge = (values: Record<string, unknown>) => input.schema.safeParse(applyPatch(draft, fields, values));
  const request = typeof input.prompt === "string" ? [{ type: "text" as const, text: input.prompt }] : input.prompt;
  return runStructuredQuery<Record<string, unknown>, R>({
    ...input,
    schema: patchSchema(fields),
    system: { ...input.system, version: `${input.system.version}+${user.version}` },
    prompt: [...request, { type: "text", text: `\n\n${text}` }],
    limits: { ...input.limits, timeoutMs: input.limits.repairTimeoutMs * PATCH_TIME_SHARE, maxBudgetUsd: input.limits.maxBudgetUsd * PATCH_BUDGET_SHARE, repairAttempts: 0 },
    web: false,
    patch: false,
    validate: (values) => {
      const parsed = merge(values);
      return parsed.success ? input.validate(parsed.data, seen) : { ok: false, error: issuesFromZod(parsed.error) };
    },
    advise: (values) => {
      const parsed = merge(values);
      return parsed.success ? (input.advise?.(parsed.data) ?? []) : [];
    },
  });
}
