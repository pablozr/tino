import type { SDKMessage, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { RECURRING_MISTAKES, addDays, toLocalDate } from "@tino/core";
import type { AbortSignalLike, RunRecord, TutorContext, TutorErrorKind, TutorEvent } from "@tino/core";
import { buildToolOptions, CHAT_STREAM_OPTIONS } from "../config/agent-options.ts";
import { classifyError, tutorErrorMessage } from "../errors/classify-error.ts";
import { consumeTurn } from "../run/consume-query.ts";
import { createRunRecorder, newCumulative } from "../run/run-recorder.ts";
import { startDeadline } from "../run/with-deadline.ts";
import { loadPrompt } from "../prompts/prompt-files.ts";
import { renderTutorContext } from "../prompts/context.prompt.ts";
import { createSdkEventMapper } from "../stream/map-sdk-message.ts";
import type { AgentDeps, ToolContext } from "../tools/tool-context.ts";
import { createToolRunner, createToolServer, TOOL_SETS } from "../tools/tool-sets.ts";
import { createAsyncQueue } from "./async-queue.ts";

/**
 * Uma query do SDK em modo streaming que sobrevive entre mensagens do aluno.
 * Reabre quando o dia, o modo ou o estudo muda, fecha por inatividade e depois de qualquer falha ou interrupção.
 */
export function createLiveConversation(deps: AgentDeps) {
  let live: {
    key: string;
    query: ReturnType<AgentDeps["queryFn"]>;
    iter: AsyncIterator<SDKMessage>;
    prompts: ReturnType<typeof createAsyncQueue<SDKUserMessage>>;
    ctx: ToolContext;
    cumulative: ReturnType<typeof newCumulative>;
    promptVersions: Record<string, string>;
  } | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let tail: Promise<void> = Promise.resolve();

  function closeLive() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
    live?.prompts.close();
    live?.query.close();
    live = null;
  }

  function openLive(context: TutorContext, key: string, signal: AbortSignalLike) {
    const mode = context.mode === "interview" ? "interview" : "chat";
    const tutor = loadPrompt("tutor.system");
    const interview = loadPrompt("interview.system");
    const systemPrompt = context.mode === "interview" ? `${tutor.text}\n\n${interview.text}` : tutor.text;
    const promptVersions = context.mode === "interview" ? { [tutor.name]: tutor.version, [interview.name]: interview.version } : { [tutor.name]: tutor.version };
    const ctx: ToolContext = {
      vault: deps.vault,
      index: deps.index,
      limits: deps.limits,
      models: deps.models,
      env: deps.env,
      cwd: deps.cwd,
      now: deps.now,
      queryFn: deps.queryFn,
      serialize: deps.serialize,
    fetchTitle: deps.fetchTitle,
      counters: new Map(),
      emit: () => {},
      onCall: () => {},
      onRun: deps.onRun,
      signal,
      parentRunId: null,
      proposed: { draft: null },
    };
    const prompts = createAsyncQueue<SDKUserMessage>();
    const options = {
      ...buildToolOptions({
        model: deps.models.chat,
        env: deps.env,
        cwd: deps.cwd,
        toolServer: createToolServer(mode, ctx),
        toolNames: TOOL_SETS[mode].map((t) => t.name),
        web: mode === "chat",
        maxTurns: deps.limits.chat.maxToolRounds + 1,
      }),
      ...CHAT_STREAM_OPTIONS,
      systemPrompt,
    };
    const query = deps.queryFn({ prompt: prompts, options, tools: createToolRunner(mode, ctx) });
    live = { key, query, iter: query[Symbol.asyncIterator](), prompts, ctx, cumulative: newCumulative(), promptVersions };
  }

  async function runTurn(input: { message: string; context: TutorContext; signal: AbortSignalLike }, push: (event: TutorEvent) => void) {
    const today = toLocalDate(deps.now());
    const courseId = input.context.study?.courseId;
    const key = `${today}|${input.context.mode}|${courseId ?? ""}`;
    if (live && live.key !== key) closeLive();
    const isNew = live === null;
    if (!live) openLive(input.context, key, input.signal);
    if (!live) return;
    if (idleTimer) clearTimeout(idleTimer);
    const current = live;

    const recorder = createRunRecorder({ kind: "chat-turn", model: deps.models.chat, promptVersions: current.promptVersions, now: deps.now, cumulative: current.cumulative });
    current.ctx.counters.clear();
    current.ctx.emit = push;
    current.ctx.onCall = recorder.onToolCall;
    current.ctx.signal = input.signal;
    current.ctx.parentRunId = recorder.runId;

    const mistakes = isNew && input.context.historySummary?.length
      ? await deps.index.recurringMistakes({
          since: addDays(today, -RECURRING_MISTAKES.windowDays),
          limit: RECURRING_MISTAKES.limit,
          minCount: RECURRING_MISTAKES.minCount,
          ...(courseId ? { courseId } : {}),
        }).catch(() => [])
      : [];
    const prefix = renderTutorContext(input.context, { withRecent: isNew, today, mistakes });
    current.prompts.push({ type: "user", message: { role: "user", content: prefix ? `${prefix}\n\n${input.message}` : input.message }, parent_tool_use_id: null });

    const toEvents = createSdkEventMapper(deps.now);
    const deadline = startDeadline({ ms: deps.limits.chat.turnTimeoutMs, signal: input.signal, stop: () => void current.query.interrupt() });
    let record: RunRecord;
    try {
      const { result, assistantError, limited } = await consumeTurn(current.iter, {
        recorder,
        onMessage(message) {
          if (message.type === "system" && message.subtype === "init") deps.onApiKeySource(message.apiKeySource);
          for (const event of toEvents(message)) push(event);
        },
        maxToolRounds: deps.limits.chat.maxToolRounds,
        onLimit: () => void current.query.interrupt(),
      });
      const failure = (kind: TutorErrorKind, message = tutorErrorMessage(kind)) => {
        push({ type: "error", kind, message });
        closeLive();
        return recorder.finish({ outcome: "error", errorKind: kind });
      };
      if (input.signal.aborted) {
        closeLive();
        record = recorder.finish({ outcome: "aborted", errorKind: null });
      } else if (deadline.timedOut()) record = failure("timeout");
      else if (limited) record = failure("limit");
      else if (!result) record = failure("unknown");
      else if (result.subtype !== "success" || result.is_error) {
        const detail = "errors" in result ? result.errors.join("; ") : result.result;
        record = failure(classifyError({ assistantError, subtype: result.subtype, message: detail }));
      } else record = recorder.finish({ outcome: "ok", errorKind: null });
    } catch {
      push({ type: "error", kind: "unknown", message: tutorErrorMessage("unknown") });
      closeLive();
      record = recorder.finish({ outcome: "error", errorKind: "unknown" });
    } finally {
      deadline.clear();
    }
    deps.onRun(record);
    if (live) idleTimer = setTimeout(closeLive, deps.limits.chat.idleCloseMs);
    idleTimer?.unref();
  }

  return {
    /** Mensagens são atendidas uma por vez; eventos saem na ordem em que chegam, inclusive os das ferramentas. */
    async *chat(input: { message: string; context: TutorContext; signal: AbortSignalLike }): AsyncGenerator<TutorEvent> {
      const previous = tail;
      let release: () => void = () => {};
      tail = new Promise<void>((resolve) => (release = resolve));
      await previous;
      const events = createAsyncQueue<TutorEvent>();
      const turn = runTurn(input, events.push).finally(() => events.close());
      try {
        yield* events;
      } finally {
        await turn.catch(() => {});
        release();
      }
    },
    close: closeLive,
  };
}
