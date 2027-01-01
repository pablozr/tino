import type { RunRecord, TutorEvent } from "@tino/core";
import { describe, expect, it } from "vitest";
import { createClaudeTutor, DEFAULT_MODELS } from "./index.ts";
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
  const tutor = createClaudeTutor({ vault: memory.vault, index: createMemoryIndex(), cwd: ".", models: DEFAULT_MODELS, env, queryFn: fake.queryFn, now: () => new Date("2026-11-30T12:00:00-03:00"), onRun: (r) => void runs.push(r), ...options });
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
    const { fake, tutor } = setup([
      [initMessage("none"), { tool: "author_lesson", input: { courseId: "backend", lessonId: "02-cache", brief: "foco em invalidação" } }, resultMessage()],
      [resultMessage({ structured: lessonDraft })],
      [resultMessage({ structured: lessonDraft })],
    ], {}, options);
    for await (const _ of tutor.chat({ message: "crie a aula de cache", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) void _;
    expect(fake.calls[1]?.options.tools).toEqual(tools);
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
});
