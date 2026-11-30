import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DEFAULT_MODELS } from "../config/models.config.ts";
import { createFakeQuery } from "../testing/fake-query.ts";
import { assistantText, initMessage, resultMessage } from "../testing/sdk-messages.ts";
import { runStructuredQuery } from "./structured-query.ts";

const schema = z.object({ title: z.string().min(1), items: z.array(z.string()).min(1) });

function run(fake: ReturnType<typeof createFakeQuery>, extra: { signal?: AbortSignal; timeoutMs?: number } = {}) {
  const runs: unknown[] = [];
  const promise = runStructuredQuery({
    queryFn: fake.queryFn,
    schema,
    model: DEFAULT_MODELS.author,
    env: { PATH: "x" },
    cwd: ".",
    system: { name: "author-test", text: "sistema", version: "v1" },
    prompt: "escreva",
    limits: { maxTurns: 4, timeoutMs: extra.timeoutMs ?? 5000, maxBudgetUsd: 1 },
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
    const { options, prompt } = fake.calls[0]!;
    expect(prompt).toBe("escreva");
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
});
