import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Result } from "@tino/core";
import { DEFAULT_MODELS } from "../config/models.config.ts";
import { createFakeQuery } from "../runtime/claude/fake-query.test-data.ts";
import { assistantText, initMessage, rawToolUse, resultMessage, toolResultMessage } from "../runtime/claude/sdk-messages.test-data.ts";
import { createClaudeRuntime } from "../runtime/claude/claude-runtime.ts";
import { normalizeUrl, runStructuredQuery } from "./structured-query.ts";

const schema = z.object({ title: z.string().min(1), items: z.array(z.string()).min(1) });

function run(fake: ReturnType<typeof createFakeQuery>, extra: { signal?: AbortSignal; timeoutMs?: number; repairAttempts?: number; web?: boolean; validate?: (value: z.infer<typeof schema>, seen: { fetchedUrls: ReadonlySet<string> }) => Result<z.infer<typeof schema>, string[]> } = {}) {
  const runs: unknown[] = [];
  const promise = runStructuredQuery({
    runtime: createClaudeRuntime(fake.queryFn),
    schema,
    model: DEFAULT_MODELS.author,
    env: { PATH: "x" },
    cwd: ".",
    system: { name: "author-test", text: "sistema", version: "v1" },
    prompt: "escreva",
    limits: { maxTurns: 4, timeoutMs: extra.timeoutMs ?? 5000, maxBudgetUsd: 1, repairAttempts: extra.repairAttempts ?? 0 },
    web: extra.web ?? false,
    validate: extra.validate ?? ((value) => ({ ok: true, value })),
    kind: "author",
    signal: extra.signal ?? new AbortController().signal,
    now: () => new Date("2026-11-30T12:00:00Z"),
    parentRunId: "parent-1",
    onRun: (r) => void runs.push(r),
  });
  return { promise, runs };
}

describe("runStructuredQuery", () => {
  it("valida a saída estruturada e monta as opções sem ferramentas", async () => {
    const fake = createFakeQuery([[initMessage(), resultMessage({ structured: { title: "A", items: ["x"] }, cost: 0.2 })]]);
    const { promise, runs } = run(fake);
    expect(await promise).toEqual({ ok: true, value: { title: "A", items: ["x"] } });
    const { options } = fake.calls[0]!;
    expect(fake.received).toEqual(["escreva"]);
    expect(options).toMatchObject({ model: "opus", effort: "medium", tools: [], settingSources: [], persistSession: false, permissionMode: "dontAsk", maxTurns: 4, maxBudgetUsd: 1, systemPrompt: "sistema", outputFormat: { type: "json_schema" } });
    expect(options.outputFormat).toMatchObject({ schema: { $schema: "http://json-schema.org/draft-07/schema#", type: "object" } });
    expect(options.mcpServers).toBeUndefined();
    expect(runs).toEqual([expect.objectContaining({ kind: "author", parentRunId: "parent-1", outcome: "ok", costUsdEstimate: 0.2, promptVersions: { "author-test": "v1" } })]);
    expect(fake.state.closed).toBe(1);
  });

  it("devolve invalid com os caminhos quando a saída não segue o schema", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: { title: "", items: [] } })]]);
    const out = await run(fake).promise;
    expect(out).toMatchObject({ ok: false, error: { kind: "invalid" } });
    if (!out.ok) expect(out.error.message).toContain("- title:");
  });

  it("classifica erro de limite do SDK", async () => {
    const fake = createFakeQuery([[resultMessage({ subtype: "error_max_budget_usd", errors: ["budget"] })]]);
    expect(await run(fake).promise).toMatchObject({ ok: false, error: { kind: "limit" } });
  });

  it("registra erro e fecha a sessão se o fluxo acabar sem resultado", async () => {
    const fake = createFakeQuery([]);
    const queryFn = fake.queryFn;
    fake.queryFn = (args) => ({
      ...queryFn(args),
      async *[Symbol.asyncIterator]() {
        yield initMessage();
      },
    });

    const { promise, runs } = run(fake, { repairAttempts: 1 });
    expect(await promise).toEqual({ ok: false, error: { kind: "unknown", message: "O modelo não devolveu resultado." } });
    expect(runs).toEqual([expect.objectContaining({ outcome: "error", errorKind: "unknown", costUsdEstimate: null })]);
    expect(fake.state.closed).toBe(1);
  });

  it("classifica erro de autenticação vindo do assistente", async () => {
    const fake = createFakeQuery([[assistantText("x", "authentication_failed"), resultMessage({ subtype: "error_during_execution", errors: ["x"] })]]);
    expect(await run(fake).promise).toMatchObject({ ok: false, error: { kind: "auth" } });
  });

  it("interrompe no prazo e devolve timeout", async () => {
    const fake = createFakeQuery([[{ hang: true }]]);
    const { promise, runs } = run(fake, { timeoutMs: 20 });
    expect(await promise).toMatchObject({ ok: false, error: { kind: "timeout" } });
    expect(fake.state.interrupted).toBe(1);
    expect(runs[0]).toMatchObject({ outcome: "error", errorKind: "timeout" });
  });

  it("aborta pelo sinal sem registrar erro", async () => {
    const fake = createFakeQuery([[{ hang: true }]]);
    const controller = new AbortController();
    const { promise, runs } = run(fake, { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    expect(await promise).toMatchObject({ ok: false });
    expect(runs[0]).toMatchObject({ outcome: "aborted", errorKind: null });
  });

  it("devolve os problemas na mesma sessão e grava uma run por turno com o custo de cada um", async () => {
    const good = { title: "A", items: ["x"] };
    const fake = createFakeQuery([[resultMessage({ structured: { title: "", items: [] }, cost: 0.2 })], [resultMessage({ structured: good, cost: 0.5 })]]);
    const { promise, runs } = run(fake, { repairAttempts: 1 });
    expect(await promise).toEqual({ ok: true, value: good });
    expect(fake.calls).toHaveLength(1);
    expect(fake.received).toHaveLength(2);
    expect(fake.received[1]).toContain("- title:");
    expect(runs).toEqual([
      expect.objectContaining({ outcome: "error", errorKind: "invalid", costUsdEstimate: 0.2 }),
      expect.objectContaining({ outcome: "ok", costUsdEstimate: 0.3 }),
    ]);
  });

  it("repara também o que o validate recusa", async () => {
    const good = { title: "A", items: ["x"] };
    const fake = createFakeQuery([[resultMessage({ structured: { title: "ruim", items: ["x"] } })], [resultMessage({ structured: good })]]);
    const validate = (value: typeof good): Result<typeof good, string[]> => (value.title === "ruim" ? { ok: false, error: ["título não pode ser ruim"] } : { ok: true, value });
    expect(await run(fake, { repairAttempts: 1, validate }).promise).toEqual({ ok: true, value: good });
    expect(fake.received[1]).toContain("título não pode ser ruim");
  });

  it("devolve invalid sem sobra de tentativas", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: { title: "", items: [] } })], [resultMessage({ structured: { title: "", items: [] } })]]);
    expect(await run(fake, { repairAttempts: 0 }).promise).toMatchObject({ ok: false, error: { kind: "invalid" } });
    expect(fake.received).toHaveLength(1);
  });

  it("entrega ao validate só as URLs que o WebFetch leu, sem erro nem redirecionamento", async () => {
    const good = { title: "A", items: ["x"] };
    const fake = createFakeQuery([
      [
        rawToolUse("WebFetch", { url: "https://Exemplo.com/a/#topo", prompt: "x" }, "t1"),
        toolResultMessage("t1", "ok"),
        rawToolUse("WebFetch", { url: "https://exemplo.com/b", prompt: "x" }, "t2"),
        toolResultMessage("t2", "falhou", true),
        rawToolUse("WebSearch", { query: "x" }, "t3"),
        toolResultMessage("t3", "ok"),
        rawToolUse("WebFetch", { url: "https://exemplo.com/c", prompt: "x" }, "t4"),
        toolResultMessage("t4", "REDIRECT DETECTED: The URL redirects to a location that was not fetched automatically."),
        rawToolUse("WebFetch", { url: "https://exemplo.com/d", prompt: "x" }, "t5"),
        toolResultMessage("t5", "A página explica o aviso REDIRECT DETECTED: e como tratá-lo."),
        resultMessage({ structured: good }),
      ],
    ]);
    let seen: string[] = [];
    const validate = (value: typeof good, got: { fetchedUrls: ReadonlySet<string> }): Result<typeof good, string[]> => {
      seen = [...got.fetchedUrls];
      return { ok: true, value };
    };
    expect(await run(fake, { web: true, validate }).promise).toMatchObject({ ok: true });
    expect(seen).toEqual(["https://exemplo.com/a", "https://exemplo.com/d"]);
    expect(fake.calls[0]?.options.tools).toEqual(["WebSearch", "WebFetch"]);
  });
});

describe("normalizeUrl", () => {
  it("tira hash e barra final e baixa o host", () => {
    expect(normalizeUrl("https://Exemplo.COM/a/#x")).toBe("https://exemplo.com/a");
    expect(normalizeUrl("https://exemplo.com/")).toBe("https://exemplo.com");
    expect(normalizeUrl("não é url")).toBe("não é url");
  });
});
