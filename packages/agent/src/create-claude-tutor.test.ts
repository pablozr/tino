import type { RunRecord, TutorEvent } from "@tino/core";
import { describe, expect, it, vi } from "vitest";
import { createClaudeTutor, DEFAULT_MODELS } from "./index.ts";
import { tutorErrorMessage } from "./errors/classify-error.ts";
import { createFakeQuery } from "./runtime/claude/fake-query.test-data.ts";
import type { ModelRuntime } from "./runtime/model-runtime.ts";
import { createMemoryIndex } from "./testing/memory-index.ts";
import { createMemoryVault } from "./testing/memory-vault.ts";
import { assistantText, initMessage, resultMessage } from "./runtime/claude/sdk-messages.test-data.ts";
import { sampleCourse, sampleDraft, sampleLesson } from "./testing/tool-test-data.ts";

const lessonDraft = sampleDraft({ title: "Cache" });

function setup(turns: Parameters<typeof createFakeQuery>[0], env: Record<string, string> = {}, options: { authorSources?: boolean } = {}) {
  const fake = createFakeQuery(turns);
  const memory = createMemoryVault({ courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] });
  const runs: RunRecord[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };
  const tutor = createClaudeTutor({ vault: memory.vault, index: createMemoryIndex(), cwd: ".", models: DEFAULT_MODELS, env, serialize, queryFn: fake.queryFn, now: () => new Date("2026-11-30T12:00:00-03:00"), onRun: (r) => void runs.push(r), ...options });
  return { fake, memory, runs, tutor };
}

describe("createClaudeTutor", () => {
  it("aceita um runtime sem tipos do Claude e mantém os eventos do chat", async () => {
    const requests: Parameters<ModelRuntime["open"]>[0][] = [];
    let closed = false;
    const runtime: ModelRuntime = {
      open(request) {
        requests.push(request);
        return {
          async *[Symbol.asyncIterator]() {
            yield { kind: "text-delta", text: "Olá" };
            yield { kind: "assistant", topLevel: true, blocks: [{ kind: "text", text: "Olá!" }] };
            yield {
              kind: "end", subtype: "success", message: "", numTurns: 1, deniedTools: [],
              cumulativeCostUsd: 0,
              cumulativeUsage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
            };
          },
          async interrupt() {},
          close() { closed = true; },
        };
      },
    };
    const tutor = createClaudeTutor({
      vault: createMemoryVault().vault,
      index: createMemoryIndex(),
      cwd: ".",
      models: DEFAULT_MODELS,
      runtime,
    });
    const events: TutorEvent[] = [];
    for await (const event of tutor.chat({ message: "Oi", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) events.push(event);
    expect(events).toEqual([{ type: "text_delta", text: "Olá" }, { type: "text", text: "Olá!" }]);
    expect(requests).toMatchObject([{ output: "text", role: "chat", model: DEFAULT_MODELS.chat, web: true }]);
    await tutor.close();
    expect(closed).toBe(true);
  });

  it("o chat escreve uma aula de ponta a ponta: tool_use, Opus estruturado, gravação e eventos", async () => {
    const { fake, memory, runs, tutor } = setup([
      [initMessage("none"), { tool: "author_lesson", input: { courseId: "backend", lessonId: "02-cache", brief: "foco em invalidação" } }, assistantText("Aula criada."), resultMessage()],
      [resultMessage({ structured: lessonDraft })],
    ]);
    const events: TutorEvent[] = [];
    for await (const event of tutor.chat({ message: "crie a aula de cache", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) events.push(event);
    expect(events.map((e) => e.type)).toEqual(["step_start", "status", "action", "step_end", "text"]);
    expect(memory.writes).toEqual(["cursos/backend/02-cache.md"]);
    expect(fake.calls.map((c) => c.options.model)).toEqual(["claude-sonnet-5-5", "opus"]);
    expect(fake.calls.map((c) => c.options.effort)).toEqual([undefined, "medium"]);
    const chat = runs.find((r) => r.kind === "chat-turn");
    const author = runs.find((r) => r.kind === "author");
    expect(author?.parentRunId).toBe(chat?.runId);
    expect(chat?.toolCalls).toEqual([expect.objectContaining({ name: "author_lesson", ok: true })]);
    expect(tutor.status().lastApiKeySource).toBe("none");
    await tutor.close();
    expect(fake.state.closed).toBe(2);
  });

  it.each([[{}, []], [{ authorSources: true }, ["WebSearch", "WebFetch"]]])("com %j, o autor chamado pelo chat recebe as ferramentas %j", async (options, tools) => {
    const signal = "authorSources" in options ? [[resultMessage({ structured: { muda: true } })]] : [];
    const { fake, tutor } = setup([
      [initMessage("none"), { tool: "author_lesson", input: { courseId: "backend", lessonId: "02-cache", brief: "foco em invalidação" } }, resultMessage()],
      ...signal,
      [resultMessage({ structured: lessonDraft })],
      [resultMessage({ structured: lessonDraft })],
    ], {}, options);
    for await (const _ of tutor.chat({ message: "crie a aula de cache", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) void _;
    expect(fake.calls[1 + signal.length]?.options.tools).toEqual(tools);
  });

  it("status informa só booleanos e o SDK nunca recebe ANTHROPIC_*", async () => {
    const { fake, tutor } = setup([[resultMessage()]], { ANTHROPIC_API_KEY: "segredo", ANTHROPIC_AUTH_TOKEN: "", PATH: "/bin" });
    for await (const _ of tutor.chat({ message: "oi", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) void _;
    expect(tutor.status()).toMatchObject({ apiKeyWasSet: true, authTokenWasSet: false });
    expect(fake.calls[0]?.options.env).not.toHaveProperty("ANTHROPIC_API_KEY");
    expect(fake.calls[0]?.options.env).toMatchObject({ PATH: "/bin" });
    await tutor.close();
  });

  it("generateSession passa pelo mesmo contexto", async () => {
    const draft = { rationale: "x", items: [{ kind: "lesson", lessonRef: { courseId: "backend", lessonId: "01-filas" } }] };
    const { tutor } = setup([[{ tool: "propose_session", input: draft }, resultMessage()]]);
    expect(await tutor.generateSession({ date: "2026-11-30", dailyMinutes: 30, signal: new AbortController().signal })).toEqual({ ok: true, value: draft });
  });

  const prepare = { courseId: "backend", lessonId: "02-cache", brief: "Cache" };

  it("prepareLesson escreve a aula pelo autor, sem abrir o chat", async () => {
    const { fake, memory, runs, tutor } = setup([[resultMessage({ structured: lessonDraft })]]);
    expect(await tutor.prepareLesson({ ...prepare, signal: new AbortController().signal })).toEqual({ ok: true, value: null });
    expect(memory.writes).toEqual(["cursos/backend/02-cache.md"]);
    expect(fake.calls.map((c) => c.options.model)).toEqual(["opus"]);
    expect(runs.map((r) => [r.kind, r.parentRunId])).toEqual([["author", null]]);
  });

  it("prepareLesson grava uma só vez quando duas escritas da mesma aula terminam juntas", async () => {
    const { memory, tutor } = setup([[resultMessage({ structured: lessonDraft })], [resultMessage({ structured: lessonDraft })]]);
    const { signal } = new AbortController();
    const results = await Promise.all([tutor.prepareLesson({ ...prepare, signal }), tutor.prepareLesson({ ...prepare, signal })]);
    expect(results).toEqual([{ ok: true, value: null }, { ok: true, value: null }]);
    expect(memory.writes).toEqual(["cursos/backend/02-cache.md"]);
  });

  it("prepareLesson devolve o tipo da falha com a mensagem para o aluno e não grava nada", async () => {
    const { memory, tutor } = setup([[resultMessage({ subtype: "error_max_budget_usd" })]]);
    const result = await tutor.prepareLesson({ ...prepare, signal: new AbortController().signal });
    expect(result).toEqual({ ok: false, error: { kind: "limit", message: tutorErrorMessage("limit") } });
    expect(memory.writes).toEqual([]);
  });

  it("prepareLesson não fala em cobrança quando o modelo gasta as tentativas sem acertar o formato", async () => {
    const { tutor } = setup([[resultMessage({ subtype: "error_max_turns" })]]);
    const result = await tutor.prepareLesson({ ...prepare, signal: new AbortController().signal });
    expect(result).toEqual({ ok: false, error: { kind: "invalid", message: tutorErrorMessage("invalid") } });
  });

  it("prepareLesson interrompida não grava nada", async () => {
    const { fake, memory, tutor } = setup([[{ hang: true }, resultMessage({ structured: lessonDraft })]]);
    const abort = new AbortController();
    const pending = tutor.prepareLesson({ ...prepare, signal: abort.signal });
    await vi.waitFor(() => expect(fake.calls).toHaveLength(1));
    abort.abort();
    expect(await pending).toMatchObject({ ok: false });
    expect(memory.writes).toEqual([]);
  });

  it("createCourse escreve o curso pelo autor; repetir encontra o que já existe", async () => {
    const outline = ["a", "b", "c"].map((id, i) => ({ id: `0${i + 1}-${id}`, title: id.toUpperCase(), concepts: [{ id, label: id.toUpperCase() }] }));
    const { fake, memory, runs, tutor } = setup([[resultMessage({ structured: { title: "Avaliar", goal: "Saber avaliar", description: "Curso.", outline } })]]);
    const input = { courseId: "avaliar-2026-11-30", brief: "Teste de 10 dias", signal: new AbortController().signal };
    expect(await tutor.createCourse(input)).toEqual({ ok: true, value: null });
    expect(memory.writes).toEqual(["cursos/avaliar-2026-11-30/COURSE.md"]);
    expect(fake.received[0]).toContain("Teste de 10 dias");
    expect(await tutor.createCourse(input)).toEqual({ ok: true, value: null });
    expect(runs.map((r) => r.kind)).toEqual(["author"]);
  });

  it("createCourse devolve o tipo da falha e não grava nada", async () => {
    const { memory, tutor } = setup([[resultMessage({ subtype: "error_max_budget_usd" })]]);
    expect(await tutor.createCourse({ courseId: "novo", brief: "x", signal: new AbortController().signal })).toEqual({ ok: false, error: { kind: "limit", message: tutorErrorMessage("limit") } });
    expect(memory.writes).toEqual([]);
  });
});
