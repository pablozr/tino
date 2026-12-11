import { mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunRecord, TutorEvent } from "@tino/core";
import { describe, expect, it, vi } from "vitest";
import { createClaudeTutor, DEFAULT_MODELS } from "./index.ts";
import { createFakeQuery } from "./testing/fake-query.ts";
import { createMemoryIndex } from "./testing/memory-index.ts";
import { createMemoryVault } from "./testing/memory-vault.ts";
import { assistantText, initMessage, resultMessage } from "./testing/sdk-messages.ts";
import { sampleCards, sampleCourse, sampleLesson } from "./testing/tool-test-data.ts";

const { id: _id, ...lessonBase } = sampleLesson({ id: "02-cache", title: "Cache" });
const lessonDraft = { ...lessonBase, cards: sampleCards };

function setup(turns: Parameters<typeof createFakeQuery>[0], env: Record<string, string> = {}) {
  const fake = createFakeQuery(turns);
  const memory = createMemoryVault({ courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] });
  const runs: RunRecord[] = [];
  const tutor = createClaudeTutor({ vault: memory.vault, index: createMemoryIndex(), cwd: ".", models: DEFAULT_MODELS, env, queryFn: fake.queryFn, now: () => new Date("2026-11-30T12:00:00-03:00"), onRun: (r) => void runs.push(r) });
  return { fake, memory, runs, tutor };
}

describe("createClaudeTutor", () => {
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

  it("status informa só booleanos e o SDK nunca recebe ANTHROPIC_*", async () => {
    const { fake, tutor } = setup([[resultMessage()]], { ANTHROPIC_API_KEY: "segredo", ANTHROPIC_AUTH_TOKEN: "", PATH: "/bin" });
    for await (const _ of tutor.chat({ message: "oi", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) void _;
    expect(tutor.status()).toMatchObject({ apiKeyWasSet: true, authTokenWasSet: false });
    expect(fake.calls[0]?.options.env).not.toHaveProperty("ANTHROPIC_API_KEY");
    expect(fake.calls[0]?.options.env).toMatchObject({ PATH: "/bin" });
    await tutor.close();
  });

  it("envia a métrica mascarada sem expor a conversa nem interromper o chat", async () => {
    await using local = await mkdtempDisposable(join(tmpdir(), "tino-langfuse-tutor-"));
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "test-project" }] }))
      .mockRejectedValueOnce(new Error("rede indisponível"));
    vi.stubGlobal("fetch", send);
    const { fake, runs, tutor } = setup([[assistantText("Resposta privada"), resultMessage()]], {
      LANGFUSE_PUBLIC_KEY: "public-test", LANGFUSE_SECRET_KEY: "secret-test",
      LANGFUSE_SYNTHETIC_PROJECT_ID: "test-project", LOCALAPPDATA: local.path,
    });
    try {
      const events: TutorEvent[] = [];
      for await (const event of tutor.chat({ message: "Pergunta privada", context: { mode: "normal", recent: [] }, signal: new AbortController().signal })) events.push(event);
      expect(events).toEqual([expect.objectContaining({ type: "text", text: "Resposta privada" })]);
      expect(runs).toMatchObject([{ kind: "chat-turn", outcome: "ok" }]);
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
      const body = String(send.mock.calls[1]?.[1]?.body);
      expect(body).toContain("[REDACTED]");
      expect(body).not.toMatch(/Pergunta privada|Resposta privada/);
      expect(fake.calls[0]?.options.env).not.toHaveProperty("LANGFUSE_SECRET_KEY");
    } finally {
      await tutor.close();
      vi.unstubAllGlobals();
    }
  });

  it("generateSession passa pelo mesmo contexto", async () => {
    const draft = { rationale: "x", items: [{ kind: "lesson", lessonRef: { courseId: "backend", lessonId: "01-filas" } }] };
    const { tutor } = setup([[{ tool: "propose_session", input: draft }, resultMessage()]]);
    expect(await tutor.generateSession({ date: "2026-11-30", dailyMinutes: 30, signal: new AbortController().signal })).toEqual({ ok: true, value: draft });
  });
});
