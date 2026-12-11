import type { AbortSignalLike, RunRecord, SessionDraft, TutorErrorKind } from "@tino/core";
import type { Result } from "@tino/core";
import { buildToolOptions } from "../../config/agent-options.ts";
import { EFFORT } from "../../config/models.config.ts";
import { classifyError, tutorErrorMessage } from "../../errors/classify-error.ts";
import { loadPrompt, renderTemplate } from "../prompt-files.ts";
import { consumeTurn } from "../../run/consume-query.ts";
import { createRunRecorder } from "../../run/run-recorder.ts";
import { startDeadline } from "../../run/with-deadline.ts";
import type { AgentDeps, ToolContext } from "../../tools/tool-context.ts";
import { createToolRunner, createToolServer, TOOL_SETS } from "../../tools/tool-sets.ts";

/** Uma query curta: o modelo lê o estado, chama `propose_session` e o rascunho validado sai de `ctx.proposed`. */
export async function generateSession(
  deps: AgentDeps,
  input: { date: string; dailyMinutes: number; signal: AbortSignalLike },
): Promise<Result<SessionDraft, { kind: TutorErrorKind; message: string }>> {
  const system = loadPrompt("session.system");
  const user = loadPrompt("session.user");
  const { limits } = deps;
  const recorder = createRunRecorder({ kind: "session", model: deps.models.session, promptVersions: { [system.name]: system.version, [user.name]: user.version }, now: deps.now });
  const ctx: ToolContext = {
    vault: deps.vault,
    index: deps.index,
    limits,
    models: deps.models,
    env: deps.env,
    cwd: deps.cwd,
    now: deps.now,
    queryFn: deps.queryFn,
    serialize: deps.serialize,
    fetchTitle: deps.fetchTitle,
    counters: new Map(),
    emit: () => {},
    onCall: recorder.onToolCall,
    onRun: deps.onRun,
    signal: input.signal,
    parentRunId: recorder.runId,
    proposed: { draft: null },
  };
  const options = {
    ...buildToolOptions({
      model: deps.models.session,
      env: deps.env,
      cwd: deps.cwd,
      toolServer: createToolServer("session", ctx),
      toolNames: TOOL_SETS.session.map((t) => t.name),
      web: false,
      maxTurns: limits.session.maxTurns,
      maxBudgetUsd: limits.session.maxBudgetUsd,
    }),
    effort: EFFORT,
    systemPrompt: system.text,
  };
  const prompt = renderTemplate(user.text, { date: input.date, dailyMinutes: String(input.dailyMinutes) });
  const query = deps.queryFn({ prompt, options, tools: createToolRunner("session", ctx) });
  const deadline = startDeadline({ ms: limits.session.timeoutMs, signal: input.signal, stop: () => void query.interrupt() });
  const fail = (kind: TutorErrorKind, outcome: RunRecord["outcome"] = "error") => {
    deps.onRun(recorder.finish({ outcome, errorKind: outcome === "aborted" ? null : kind }));
    return { ok: false as const, error: { kind, message: tutorErrorMessage(kind) } };
  };
  try {
    const { result, assistantError } = await consumeTurn(query[Symbol.asyncIterator](), {
      recorder,
      onMessage(message) {
        if (message.type === "system" && message.subtype === "init") deps.onApiKeySource(message.apiKeySource);
      },
      maxToolRounds: null,
      onLimit: () => {},
    });
    if (input.signal.aborted) return fail("unknown", "aborted");
    if (deadline.timedOut()) return fail("timeout");
    if (!result) return fail("unknown");
    if (result.subtype !== "success" || result.is_error) {
      const detail = "errors" in result ? result.errors.join("; ") : result.result;
      return fail(classifyError({ assistantError, subtype: result.subtype, message: detail }));
    }
    if (!ctx.proposed.draft) return fail("invalid");
    deps.onRun(recorder.finish({ outcome: "ok", errorKind: null }));
    return { ok: true, value: ctx.proposed.draft };
  } catch {
    return fail("unknown");
  } finally {
    deadline.clear();
    query.close();
  }
}
