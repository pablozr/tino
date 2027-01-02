import { RECURRING_MISTAKES, addDays, exerciseAssessment, toLocalDate } from "@tino/core";
import type { Language, ModelName, RunRecord, TutorErrorKind, TutorEvent, TutorPort } from "@tino/core";
import type { RuntimeEvent, RuntimeSession } from "../../runtime/model-runtime.ts";
import { classifyError, tutorErrorMessage } from "../../errors/classify-error.ts";
import { consumeTurn } from "../../run/consume-query.ts";
import { createRunRecorder, newCumulative } from "../../run/run-recorder.ts";
import { startDeadline } from "../../run/with-deadline.ts";
import { localizedPrompt } from "../prompt-files.ts";
import { renderTutorContext } from "./context.prompt.ts";
import { createTutorEventMapper } from "../../stream/map-runtime-event.ts";
import type { AgentDeps, LessonPreviews, ToolContext } from "../../tools/tool-context.ts";
import { scopeTools } from "../../tools/tool-sets.ts";
import { createAsyncQueue } from "../../run/async-queue.ts";

type ChatInput = Parameters<TutorPort["chat"]>[0];

/**
 * Uma query do SDK em modo streaming que sobrevive entre mensagens do aluno.
 * Reabre quando o dia, o modo ou o estudo muda, fecha por inatividade e depois de qualquer falha ou interrupção.
 */
export function createLiveConversation(deps: AgentDeps) {
  type ChatRuntime = Awaited<ReturnType<NonNullable<AgentDeps["selectChatRuntime"]>>>;
  let live: {
    key: string;
    reportedModel?: string;
    query: RuntimeSession;
    iter: AsyncIterator<RuntimeEvent>;
    prompts: ReturnType<typeof createAsyncQueue<string>>;
    ctx: ToolContext;
    cumulative: ReturnType<typeof newCumulative>;
    promptVersions: Record<string, string>;
  } | null = null;
  // Fora de `live`: a query do SDK reabre (inatividade, falha, outro modelo) sem a conversa do aluno mudar.
  const previewsByConversation = new Map<string, LessonPreviews>();
  let openedBefore = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let tail: Promise<void> = Promise.resolve();

  function closeLive() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
    live?.prompts.close();
    live?.query.close();
    live = null;
  }

  function openLive({ context, signal }: ChatInput, key: string, model: ModelName, effort: RunRecord["effort"], pilot: ChatRuntime, language: Language) {
    const mode = context.mode === "interview" ? "interview" : "chat";
    const tutor = localizedPrompt("tutor.system", language);
    const interview = localizedPrompt("interview.system", language);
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
      runtime: deps.runtime,
      serialize: deps.serialize,
      fetchTitle: deps.fetchTitle,
      counters: new Map(),
      emit: () => {},
      onCall: () => {},
      onRun: deps.onRun,
      signal,
      parentRunId: null,
      proposed: { draft: null },
      ...(deps.language ? { language: deps.language } : {}),
      ...(deps.authorSources ? { authorSources: true } : {}),
    };
    const prompts = createAsyncQueue<string>();
    const runtime = pilot ? pilot.open(ctx) : deps.runtime;
    const query = runtime.open({
      output: "text",
      role: mode,
      model,
      ...(effort && effort !== "default" ? { effort } : {}),
      env: deps.env,
      cwd: deps.cwd,
      tools: scopeTools(mode, ctx),
      web: mode === "chat",
      maxRounds: deps.limits.chat.maxToolRounds + 1,
      systemPrompt,
      messages: prompts,
    });
    live = { key, query, iter: query[Symbol.asyncIterator](), prompts, ctx, cumulative: newCumulative(), promptVersions };
  }

  async function runTurn(input: ChatInput, push: (event: TutorEvent) => void) {
    const language = deps.language ? await deps.language() : "pt";
    let pilot: ChatRuntime = null;
    try {
      if (input.context.mode !== "interview" && deps.selectChatRuntime) pilot = await deps.selectChatRuntime();
    } catch {
      push({ type: "error", kind: "unknown", message: "Não foi possível iniciar o motor escolhido. Confira a preferência do chat e a instalação do piloto Codex." });
      return;
    }
    if (input.signal.aborted) return;
    const today = toLocalDate(deps.now());
    const courseId = input.context.study?.courseId;
    // Trocar de direção ou fechar o teste muda a abertura: a conversa viva recomeça com ela.
    const direction = input.context.direction && [input.context.direction.title, input.context.direction.trial.state];
    const model = input.modelChoice?.model ?? deps.models.chat;
    const effort = input.modelChoice?.effort;
    const key = JSON.stringify([today, input.context.mode, courseId, direction, model, effort === "default" ? undefined : effort, language]);
    if (live && (pilot || live.key !== key)) closeLive();
    const isNew = live === null;
    if (!live) openLive(input, key, model, effort, pilot, language);
    if (!live) return;
    if (idleTimer) clearTimeout(idleTimer);
    const current = live;

    const session = isNew ? (openedBefore ? "reopened" : "new") : "continued";
    openedBefore = true;
    const recorder = createRunRecorder({ kind: "chat-turn", model: pilot?.model ?? model, effort: pilot ? undefined : effort, promptVersions: current.promptVersions, now: deps.now, cumulative: current.cumulative, session });
    current.ctx.counters.clear();
    current.ctx.emit = push;
    current.ctx.onCall = recorder.onToolCall;
    current.ctx.signal = input.signal;
    current.ctx.parentRunId = recorder.runId;
    // A conversa de um estudo é a dele; a geral é a do dia.
    const conversationKey = courseId ?? today;
    const previews = previewsByConversation.get(conversationKey) ?? { turn: 0, shown: new Map<string, number>() };
    previewsByConversation.set(conversationKey, previews);
    previews.turn++;
    current.ctx.lessonPreviews = previews;

    const mistakes = isNew && input.context.historySummary?.length
      ? await deps.index.recurringMistakes({
          since: addDays(today, -RECURRING_MISTAKES.windowDays),
          limit: RECURRING_MISTAKES.limit,
          minCount: RECURRING_MISTAKES.minCount,
          ...(courseId ? { courseId } : { excludeCourseIds: (await deps.vault.readStudies()).archived }),
        }).catch(() => [])
      : [];
    const lesson = input.context.lesson;
    // A cada mensagem: o aluno pode enviar o exercício no meio da conversa.
    const exerciseSent = lesson
      ? await deps.vault.listAssessments().then((all) => exerciseAssessment(all, lesson.ref) !== undefined, () => undefined)
      : undefined;
    const prefix = renderTutorContext(input.context, { withRecent: isNew, today, mistakes, exerciseSent });
    current.prompts.push(prefix ? `${prefix}\n\n${input.message}` : input.message);

    const toEvents = createTutorEventMapper(deps.now);
    if (pilot) input.onEngine?.("codex", pilot.model);
    const deadline = startDeadline({ ms: deps.limits.chat.turnTimeoutMs, signal: input.signal, stop: () => void current.query.interrupt() });
    let record: RunRecord;
    try {
      const { result, assistantError, limited } = await consumeTurn(current.iter, {
        recorder,
        onMessage(message) {
          if (message.kind === "start") {
            deps.onApiKeySource(message.apiKeySource);
            current.reportedModel = message.model;
          }
          if (message.kind === "assistant" && message.topLevel && message.model) current.reportedModel = message.model;
          for (const event of toEvents(message)) push(event);
        },
        maxToolRounds: deps.limits.chat.maxToolRounds,
        onLimit: () => void current.query.interrupt(),
      });
      const failure = (kind: TutorErrorKind, message = pilot && kind === "unknown"
        ? "O Codex não respondeu. Confira o login da assinatura e a instalação do piloto."
        : tutorErrorMessage(kind)) => {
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
      else if (result.kind === "error") {
        record = failure(classifyError({ assistantError, subtype: result.subtype, message: result.message }));
      } else record = recorder.finish({ outcome: "ok", errorKind: null });
    } catch {
      push({ type: "error", kind: "unknown", message: tutorErrorMessage("unknown") });
      closeLive();
      record = recorder.finish({ outcome: "error", errorKind: "unknown" });
    } finally {
      deadline.clear();
      if (pilot) closeLive();
    }
    deps.onRun(record);
    // Resposta parada ou com falha pode não ter chegado ao aluno: a prévia dela não vale.
    if (record.outcome !== "ok") for (const [key, turn] of previews.shown) if (turn === previews.turn) previews.shown.delete(key);
    const usedModel = current.reportedModel ?? pilot?.model ?? model;
    if (record.outcome === "ok" && usedModel !== "default") input.onModel?.(usedModel);
    if (live) idleTimer = setTimeout(closeLive, deps.limits.chat.idleCloseMs);
    idleTimer?.unref();
  }

  return {
    /** Mensagens são atendidas uma por vez; eventos saem na ordem em que chegam, inclusive os das ferramentas. */
    async *chat(input: ChatInput): AsyncGenerator<TutorEvent> {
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
