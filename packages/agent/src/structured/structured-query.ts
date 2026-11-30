import { z } from "zod";
import { issuesFromZod } from "@tino/core";
import type { AbortSignalLike, ModelName, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { buildStructuredOptions } from "../config/agent-options.ts";
import { classifyError } from "../errors/classify-error.ts";
import { consumeTurn } from "../run/consume-query.ts";
import type { QueryFn } from "../run/query-fn.ts";
import { createRunRecorder } from "../run/run-recorder.ts";
import { startDeadline } from "../run/with-deadline.ts";

type Prompt = { name: string; text: string; version: string };

/**
 * Uma chamada ao modelo sem ferramentas que devolve dados no schema dado.
 * Em falha, `message` descreve o problema em texto que pode ser devolvido ao modelo num reparo.
 */
export async function runStructuredQuery<T>(input: {
  queryFn: QueryFn;
  schema: z.ZodType<T>;
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  system: Prompt;
  prompt: string;
  limits: { maxTurns: number; timeoutMs: number; maxBudgetUsd: number };
  kind: RunRecord["kind"];
  signal: AbortSignalLike;
  now: () => Date;
  parentRunId: string | null;
  onRun: (record: RunRecord) => void;
}): Promise<Result<T, { kind: TutorErrorKind; message: string }>> {
  const recorder = createRunRecorder({ kind: input.kind, model: input.model, promptVersions: { [input.system.name]: input.system.version }, now: input.now, parentRunId: input.parentRunId });
  // O Claude Code valida o schema com draft-07; o draft 2020-12 (padrão do zod) é recusado antes da chamada.
  const jsonSchema = z.toJSONSchema(input.schema, { target: "draft-7" });
  const options = {
    ...buildStructuredOptions({ model: input.model, env: input.env, cwd: input.cwd, jsonSchema, maxTurns: input.limits.maxTurns, maxBudgetUsd: input.limits.maxBudgetUsd }),
    systemPrompt: input.system.text,
  };
  const query = input.queryFn({ prompt: input.prompt, options, tools: { call: async () => ({ ok: false, code: "precondition_failed", text: "Sem ferramentas nesta chamada." }) } });
  const deadline = startDeadline({ ms: input.limits.timeoutMs, signal: input.signal, stop: () => void query.interrupt() });
  const fail = (kind: TutorErrorKind, message: string, outcome: RunRecord["outcome"] = "error") => {
    input.onRun(recorder.finish({ outcome, errorKind: outcome === "aborted" ? null : kind }));
    return { ok: false as const, error: { kind, message } };
  };
  try {
    const { result, assistantError } = await consumeTurn(query[Symbol.asyncIterator](), { recorder, maxToolRounds: null, onLimit: () => {} });
    if (input.signal.aborted) return fail("unknown", "Cancelado.", "aborted");
    if (deadline.timedOut()) return fail("timeout", "A chamada ao modelo passou do tempo limite.");
    if (!result) return fail("unknown", "O modelo não devolveu resultado.");
    if (result.subtype !== "success" || result.is_error) {
      const message = "errors" in result ? result.errors.join("; ") : result.result;
      return fail(classifyError({ assistantError, subtype: result.subtype, message }), message);
    }
    const parsed = input.schema.safeParse(result.structured_output);
    if (!parsed.success) {
      return fail("invalid", issuesFromZod(parsed.error).map((i) => (i.path ? `- ${i.path}: ${i.message}` : `- ${i.message}`)).join("\n"));
    }
    input.onRun(recorder.finish({ outcome: "ok", errorKind: null }));
    return { ok: true, value: parsed.data };
  } finally {
    deadline.clear();
    query.close();
  }
}
