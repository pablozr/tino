import { afterEach, describe, expect, it, vi } from "vitest";
import { assistantText, assistantToolUse, initMessage, rawToolUse, resultMessage, toolResultMessage } from "../runtime/claude/sdk-messages.test-data.ts";
import { normalizeClaudeEvent } from "../runtime/claude/normalize-event.ts";
import { consumeTurn } from "./consume-query.ts";
import { createRunRecorder, newCumulative } from "./run-recorder.ts";
import { startDeadline } from "./with-deadline.ts";

const recorderOpts = { kind: "chat-turn", model: "sonnet", promptVersions: { tutor: "abc" }, now: () => new Date("2026-11-30T12:00:00Z") } as const;

async function* feed(items: Parameters<typeof normalizeClaudeEvent>[0][]) {
  for (const item of items) yield normalizeClaudeEvent(item)!;
}

describe("createRunRecorder", () => {
  it("monta um RunRecord válido com custo, uso, rodadas e negações", () => {
    const recorder = createRunRecorder(recorderOpts);
    for (const m of [initMessage("none"), assistantToolUse("read_lesson", {}), resultMessage({ cost: 0.5, usage: { inputTokens: 100, outputTokens: 20 }, denied: ["Bash"], numTurns: 2 })]) recorder.onMessage(normalizeClaudeEvent(m)!);
    recorder.onToolCall({ name: "read_lesson", ok: true, errorCode: null, durationMs: 3 });
    const record = recorder.finish({ outcome: "ok", errorKind: null });
    expect(record).toMatchObject({
      kind: "chat-turn",
      apiKeySource: "none",
      numTurns: 2,
      toolRounds: 1,
      deniedTools: ["Bash"],
      costUsdEstimate: 0.5,
      usage: { inputTokens: 100, outputTokens: 20 },
      resultSubtype: "success",
    });
    expect(record.toolCalls).toHaveLength(1);
  });

  it("registra as chamadas web pelo resultado correspondente, com e sem erro", () => {
    let ms = 0;
    const recorder = createRunRecorder({ ...recorderOpts, now: () => new Date(ms) });
    recorder.onMessage(normalizeClaudeEvent(rawToolUse("WebFetch", { url: "https://a.dev" }, "w1"))!);
    ms = 40;
    recorder.onMessage(normalizeClaudeEvent(toolResultMessage("w1", "404", true))!);
    recorder.onMessage(normalizeClaudeEvent(rawToolUse("WebSearch", { query: "filas" }, "w2"))!);
    ms = 100;
    recorder.onMessage(normalizeClaudeEvent(toolResultMessage("w2", "ok"))!);
    recorder.onMessage(normalizeClaudeEvent(toolResultMessage("desconhecido", "ignorado"))!);
    expect(recorder.finish({ outcome: "ok", errorKind: null }).toolCalls).toEqual([
      { name: "WebFetch", ok: false, errorCode: "tool_error", durationMs: 40 },
      { name: "WebSearch", ok: true, errorCode: null, durationMs: 60 },
    ]);
  });

  it("soma só deltas do resultado, mesmo com blocos repetidos da mesma resposta", () => {
    const cumulative = newCumulative();
    const first = createRunRecorder({ ...recorderOpts, cumulative });
    const assistant = assistantText("Oi", undefined, { input_tokens: 100, output_tokens: 12 });
    const result = resultMessage({ cost: 0.1, usage: { inputTokens: 100, outputTokens: 12, cacheReadInputTokens: 40, cacheCreationInputTokens: 20 } });
    for (const message of [assistant, assistant, result, result]) first.onMessage(normalizeClaudeEvent(message)!);
    const second = createRunRecorder({ ...recorderOpts, cumulative });
    second.onMessage(normalizeClaudeEvent(resultMessage({ cost: 0.25, usage: { inputTokens: 160, outputTokens: 18, cacheReadInputTokens: 110, cacheCreationInputTokens: 21 } }))!);
    expect(first.finish({ outcome: "ok", errorKind: null })).toMatchObject({
      costUsdEstimate: 0.1,
      usage: { inputTokens: 100, outputTokens: 12, cacheReadInputTokens: 40, cacheCreationInputTokens: 20 },
    });
    const record = second.finish({ outcome: "ok", errorKind: null });
    expect(record.costUsdEstimate).toBeCloseTo(0.15);
    expect(record.usage).toEqual({ inputTokens: 60, outputTokens: 6, cacheReadInputTokens: 70, cacheCreationInputTokens: 1 });
  });

  it("mede retornos UTF-8 pelo ID da chamada, mesmo com blocos duplicados ou resultado no turno seguinte", () => {
    const cumulative = newCumulative();
    const first = createRunRecorder({ ...recorderOpts, cumulative });
    const lesson = assistantToolUse("read_lesson", {}, "lesson");
    const lessonResult = toolResultMessage("lesson", "ação");
    for (const message of [
      lesson, lesson, lessonResult, lesson, lessonResult,
      assistantToolUse("read_study_state", {}, "state"), toolResultMessage("state", "oi"),
      assistantToolUse("search_vault", {}, "search"), toolResultMessage("search", "[]"),
      assistantToolUse("write_plan", {}, "write"), toolResultMessage("write", "ignorado"),
      rawToolUse("WebFetch", {}, "web"),
    ]) first.onMessage(normalizeClaudeEvent(message)!);
    expect(first.finish({ outcome: "ok", errorKind: null }).toolResults).toEqual([
      { name: "read_lesson", bytes: 6 },
      { name: "read_study_state", bytes: 2 },
      { name: "search_vault", bytes: 2 },
    ]);
    const second = createRunRecorder({ ...recorderOpts, cumulative });
    second.onMessage(normalizeClaudeEvent(toolResultMessage("web", "fonte"))!);
    second.onMessage(normalizeClaudeEvent(toolResultMessage("web", "fonte"))!);
    expect(second.finish({ outcome: "ok", errorKind: null }).toolResults).toEqual([{ name: "WebFetch", bytes: 5 }]);
  });

  it("registra erro e aborto", () => {
    const record = createRunRecorder(recorderOpts).finish({ outcome: "error", errorKind: "timeout" });
    expect(record).toMatchObject({ outcome: "error", errorKind: "timeout", costUsdEstimate: null });
  });

  it("soma uso de vários modelos, inclui cache e registra cada negação uma vez", () => {
    const message = resultMessage({ cost: 0.5, denied: ["Edit", "Read", "Edit"] });
    if (message.type !== "result") throw new Error("Esperava mensagem de resultado do SDK.");
    const modelUsage = Object.values(message.modelUsage)[0]!;
    const recorder = createRunRecorder(recorderOpts);
    recorder.onMessage(normalizeClaudeEvent({
      ...message,
      modelUsage: {
        tutor: { ...modelUsage, inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 30, cacheCreationInputTokens: 40 },
        helper: { ...modelUsage, inputTokens: 15, outputTokens: 2, cacheReadInputTokens: 8, cacheCreationInputTokens: 12 },
      },
    })!);
    expect(recorder.finish({ outcome: "ok", errorKind: null })).toMatchObject({
      deniedTools: ["Edit", "Read"],
      costUsdEstimate: 0.5,
      usage: { inputTokens: 115, outputTokens: 22, cacheReadInputTokens: 38, cacheCreationInputTokens: 52 },
    });
  });
});

describe("consumeTurn", () => {
  it("para no result e guarda o erro do assistente", async () => {
    const iter = feed([initMessage(), assistantText("falhou", "rate_limit"), resultMessage({ subtype: "error_during_execution" }), assistantText("próximo turno")])[Symbol.asyncIterator]();
    const out = await consumeTurn(iter, { recorder: createRunRecorder(recorderOpts), maxToolRounds: null, onLimit: () => {} });
    expect(out).toMatchObject({ assistantError: "rate_limit", limited: false, result: { subtype: "error_during_execution" } });
    expect((await iter.next()).value).toMatchObject({ kind: "assistant" });
  });

  it("chama onLimit uma vez quando passa do máximo de rodadas", async () => {
    const onLimit = vi.fn();
    const iter = feed([assistantToolUse("a", {}, "1"), assistantToolUse("a", {}, "2"), assistantToolUse("a", {}, "3"), resultMessage()])[Symbol.asyncIterator]();
    const out = await consumeTurn(iter, { recorder: createRunRecorder(recorderOpts), maxToolRounds: 1, onLimit });
    expect(out.limited).toBe(true);
    expect(onLimit).toHaveBeenCalledTimes(1);
  });

  it("devolve result nulo se o fluxo acabar antes", async () => {
    const out = await consumeTurn(feed([assistantText("x")])[Symbol.asyncIterator](), { recorder: createRunRecorder(recorderOpts), maxToolRounds: null, onLimit: () => {} });
    expect(out.result).toBeNull();
  });
});

describe("startDeadline", () => {
  afterEach(() => vi.useRealTimers());

  it("para por prazo e marca timedOut", () => {
    vi.useFakeTimers();
    const stop = vi.fn();
    const deadline = startDeadline({ ms: 1000, signal: new AbortController().signal, stop });
    vi.advanceTimersByTime(1000);
    expect(stop).toHaveBeenCalledOnce();
    expect(deadline.timedOut()).toBe(true);
  });

  it("para por aborto sem marcar timedOut, e clear cancela o prazo", () => {
    vi.useFakeTimers();
    const stop = vi.fn();
    const controller = new AbortController();
    const deadline = startDeadline({ ms: 1000, signal: controller.signal, stop });
    controller.abort();
    expect(stop).toHaveBeenCalledOnce();
    deadline.clear();
    vi.advanceTimersByTime(5000);
    expect(stop).toHaveBeenCalledOnce();
    expect(deadline.timedOut()).toBe(false);
  });
});
