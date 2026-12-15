import type { RunRecord } from "@tino/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "../../config/limits.ts";
import { DEFAULT_MODELS } from "../../config/models.config.ts";
import { createClaudeRuntime } from "../../runtime/claude/claude-runtime.ts";
import { createFakeQuery } from "../../runtime/claude/fake-query.test-data.ts";
import { createMemoryIndex } from "../../testing/memory-index.ts";
import { createMemoryVault } from "../../testing/memory-vault.ts";
import { assistantText, initMessage, resultMessage } from "../../runtime/claude/sdk-messages.test-data.ts";
import { sampleCourse, sampleLesson } from "../../testing/tool-test-data.ts";
import { generateSession } from "./generate-session.ts";

const draft = { rationale: "Começar pela aula de filas.", items: [{ kind: "lesson", lessonRef: { courseId: "backend", lessonId: "01-filas" } }] };

function setup(turns: Parameters<typeof createFakeQuery>[0], tweak: (limits: typeof DEFAULT_LIMITS) => void = () => {}, language?: () => Promise<"pt" | "en">) {
  const fake = createFakeQuery(turns);
  const limits = structuredClone(DEFAULT_LIMITS);
  tweak(limits);
  const runs: RunRecord[] = [];
  const run = (signal: AbortSignal = new AbortController().signal) =>
    generateSession(
      {
        vault: createMemoryVault({ courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] }).vault,
        index: createMemoryIndex(),
        limits,
        models: DEFAULT_MODELS,
        env: {},
        cwd: ".",
        now: () => new Date("2026-11-30T12:00:00-03:00"),
        runtime: createClaudeRuntime(fake.queryFn),
        serialize: (task) => task(),
        fetchTitle: async () => null,
        onRun: (r) => void runs.push(r),
        onApiKeySource: () => {},
        ...(language ? { language } : {}),
      },
      { date: "2026-11-30", dailyMinutes: 30, signal },
    );
  return { fake, runs, run };
}

describe("generateSession", () => {
  it("devolve o rascunho aceito por propose_session e registra a run", async () => {
    const { fake, runs, run } = setup([[initMessage(), { tool: "propose_session", input: draft }, assistantText("Pronto."), resultMessage()]]);
    const result = await run();
    expect(result).toEqual({ ok: true, value: draft });
    expect(fake.calls[0]?.prompt).toContain("30 minutos");
    expect(fake.calls[0]?.options.model).toBe("haiku");
    expect(fake.calls[0]?.options.effort).toBe("medium");
    expect(fake.calls[0]?.options.maxBudgetUsd).toBe(0.25);
    expect(runs).toEqual([expect.objectContaining({ kind: "session", outcome: "ok", toolCalls: [expect.objectContaining({ name: "propose_session", ok: true })] })]);
    expect(fake.state.closed).toBe(1);
  });

  it("usa o idioma do app no prompt da sessão", async () => {
    const { fake, run } = setup([[{ tool: "propose_session", input: draft }, resultMessage()]], () => {}, async () => "en");
    expect(await run()).toEqual({ ok: true, value: draft });
    expect(String(fake.calls[0]?.options.systemPrompt)).toContain("Escreva em inglês.");
  });

  it("falha como invalid quando o modelo termina sem propor", async () => {
    const { run, runs } = setup([[assistantText("Não sei."), resultMessage()]]);
    expect(await run()).toMatchObject({ ok: false, error: { kind: "invalid" } });
    expect(runs[0]).toMatchObject({ outcome: "error", errorKind: "invalid" });
  });

  it("ignora um rascunho rejeitado pela ferramenta", async () => {
    const bad = { ...draft, items: [{ kind: "lesson", lessonRef: { courseId: "backend", lessonId: "09-nada" } }] };
    const { run } = setup([[{ tool: "propose_session", input: bad }, resultMessage()]]);
    expect(await run()).toMatchObject({ ok: false, error: { kind: "invalid" } });
  });

  it("classifica erro do SDK e estouro de tempo", async () => {
    expect(await setup([[resultMessage({ subtype: "error_max_budget_usd", errors: ["budget"] })]]).run()).toMatchObject({ ok: false, error: { kind: "limit" } });
    expect(await setup([[{ hang: true }]], (l) => void (l.session.timeoutMs = 20)).run()).toMatchObject({ ok: false, error: { kind: "timeout" } });
  });

  it("aborta pelo sinal sem classificar como erro", async () => {
    const { run, runs } = setup([[{ hang: true }]]);
    const controller = new AbortController();
    const pending = run(controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 10));
    controller.abort();
    await pending;
    expect(runs[0]).toMatchObject({ outcome: "aborted", errorKind: null });
  });
});
