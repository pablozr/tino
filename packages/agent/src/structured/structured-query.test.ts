import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Result } from "@tino/core";
import { DEFAULT_MODELS } from "../config/models.config.ts";
import { createFakeQuery } from "../runtime/claude/fake-query.test-data.ts";
import { assistantText, initMessage, rawToolUse, resultMessage, toolResultMessage } from "../runtime/claude/sdk-messages.test-data.ts";
import { createClaudeRuntime } from "../runtime/claude/claude-runtime.ts";
import type { ModelRuntime } from "../runtime/model-runtime.ts";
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
    limits: { maxTurns: 4, timeoutMs: extra.timeoutMs ?? 5000, repairTimeoutMs: extra.timeoutMs ?? 5000, maxBudgetUsd: 1, repairAttempts: extra.repairAttempts ?? 0 },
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

  it("entrega ao validate só as URLs que o WebFetch leu, sem erro, redirecionamento nem página que não existe", async () => {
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
        rawToolUse("WebFetch", { url: "https://exemplo.com/e", prompt: "x" }, "t6"),
        toolResultMessage("t6", "The server returned HTTP 404 Not Found.\n\nThe response body was not retrieved."),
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

describe("reparo por campo", () => {
  const draftSchema = z.object({ title: z.string(), steps: z.array(z.object({ text: z.string(), options: z.array(z.string().max(5)) })) });
  type Draft = z.infer<typeof draftSchema>;
  const bad: Draft = { title: "Filas", steps: [{ text: "um", options: ["a", "b"] }, { text: "dois", options: ["longa demais", "c"] }] };
  const fixed: Draft = { ...bad, steps: [bad.steps[0]!, { text: "dois", options: ["curta", "c"] }] };
  const start = (fake: ReturnType<typeof createFakeQuery>, extra: { runtime?: ModelRuntime; signal?: AbortSignal; timeoutMs?: number; validate?: (value: Draft) => Result<Draft, { path?: string; message: string }[]>; advise?: (value: Draft) => { path?: string; message: string }[] } = {}) => {
    const runs: unknown[] = [];
    const promise = runStructuredQuery<Draft>({
      runtime: extra.runtime ?? createClaudeRuntime(fake.queryFn),
      schema: draftSchema, model: DEFAULT_MODELS.author, env: {}, cwd: ".",
      system: { name: "author-test", text: "sistema", version: "v1" }, prompt: "escreva",
      limits: { maxTurns: 4, timeoutMs: extra.timeoutMs ?? 5000, repairTimeoutMs: extra.timeoutMs ?? 5000, maxBudgetUsd: 2, repairAttempts: 1 },
      web: true, patch: true, validate: extra.validate ?? ((value) => ({ ok: true, value })), advise: extra.advise,
      kind: "author", signal: extra.signal ?? new AbortController().signal, now: () => new Date("2026-11-30T12:00:00Z"), parentRunId: null,
      onRun: (r) => void runs.push(r),
    });
    return { promise, runs };
  };

  it("pede só o campo apontado, numa chamada sem web, e junta o valor ao rascunho", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: bad, cost: 0.5 })], [resultMessage({ structured: { campo_1: "curta" }, cost: 0.1 })]]);
    const { promise, runs } = start(fake);
    expect(await promise).toEqual({ ok: true, value: fixed });
    expect(fake.calls).toHaveLength(2);
    const patch = fake.calls[1]!.options;
    expect(patch.tools).toEqual([]);
    expect(patch.systemPrompt).toBe("sistema");
    expect(patch.outputFormat).toMatchObject({ schema: { required: ["campo_1"], additionalProperties: false, properties: { campo_1: { type: "string" } } } });
    expect(fake.received[1]).toContain(JSON.stringify(bad));
    expect(fake.received[1]).toContain("- campo_1: steps[1].options[0]: ");
    expect(runs).toEqual([expect.objectContaining({ outcome: "error", errorKind: "invalid", costUsdEstimate: 0.5 }), expect.objectContaining({ outcome: "ok", costUsdEstimate: 0.1 })]);
    expect(fake.state.closed).toBe(2);
  });

  it("os tetos das duas chamadas somados não passam do teto da consulta", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [resultMessage({ structured: { campo_1: "curta" } })]]);
    await start(fake).promise;
    expect(fake.calls.reduce((sum, call) => sum + (call.options.maxBudgetUsd ?? 0), 0)).toBeCloseTo(2);
  });

  it.each([
    ["valor ainda inválido", [resultMessage({ structured: { campo_1: "ainda longa" } })]],
    ["campo que ninguém pediu", [resultMessage({ structured: { campo_1: "curta", title: "Outro" } })]],
    ["campo que faltou", [resultMessage({ structured: {} })]],
    ["erro do modelo", [resultMessage({ subtype: "error_max_budget_usd", errors: ["budget"] })]],
  ])("cai no reenvio inteiro, uma vez só, na conversa original: %s", async (_name, patchTurn) => {
    const whole = { ...fixed, title: "Reenviada" };
    const fake = createFakeQuery([[resultMessage({ structured: bad })], patchTurn, [resultMessage({ structured: whole })]]);
    expect(await start(fake).promise).toEqual({ ok: true, value: whole });
    expect(fake.calls).toHaveLength(2);
    expect(fake.received[2]).toContain("Envie de novo o objeto completo");
  });

  it("refaz a validação completa depois de juntar", async () => {
    const seen: Draft[] = [];
    const validate = (value: Draft): Result<Draft, { path?: string; message: string }[]> => {
      seen.push(value);
      return value.steps[1]!.options[0] === "curta" ? { ok: false, error: [{ path: "title", message: "ruim" }] } : { ok: true, value };
    };
    const whole = { ...fixed, steps: [fixed.steps[0]!, { text: "dois", options: ["ok", "c"] }] };
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [resultMessage({ structured: { campo_1: "curta" } })], [resultMessage({ structured: whole })]]);
    expect(await start(fake, { validate }).promise).toEqual({ ok: true, value: whole });
    expect(seen).toEqual([fixed, whole]);
  });

  it("vai direto ao reenvio inteiro quando o problema não aponta para um campo", async () => {
    const validate = (value: Draft): Result<Draft, { path?: string; message: string }[]> => (value.title === "Filas" ? { ok: false, error: [{ path: "texto", message: "ruim" }] } : { ok: true, value });
    const whole = { ...fixed, title: "Outra" };
    const fake = createFakeQuery([[resultMessage({ structured: fixed })], [resultMessage({ structured: whole })]]);
    expect(await start(fake, { validate }).promise).toEqual({ ok: true, value: whole });
    expect(fake.calls).toHaveLength(1);
  });

  describe("com ressalva", () => {
    const advise = (value: Draft) => (value.title === "Filas" ? [{ path: "title", message: "título fraco" }] : []);

    it("pede o campo da ressalva junto com os recusados", async () => {
      const validate = (value: Draft): Result<Draft, { path?: string; message: string }[]> => (value.steps[0]!.text === "um" ? { ok: false, error: [{ path: "steps[0].text", message: "ruim" }] } : { ok: true, value });
      const fake = createFakeQuery([[resultMessage({ structured: fixed })], [resultMessage({ structured: { campo_1: "Filas e avisos", campo_2: "1" } })]]);
      expect(await start(fake, { validate, advise }).promise).toEqual({ ok: true, value: { title: "Filas e avisos", steps: [{ ...fixed.steps[0]!, text: "1" }, fixed.steps[1]] } });
    });

    it.each([
      ["a correção falha", [resultMessage({ subtype: "error_max_budget_usd" })]],
      ["a correção não resolve", [resultMessage({ structured: { campo_1: "Filas" } })]],
    ])("aceita a resposta com aviso no log, sem reenvio inteiro, quando %s", async (_name, patchTurn) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const fake = createFakeQuery([[resultMessage({ structured: fixed })], patchTurn]);
      expect(await start(fake, { advise }).promise).toEqual({ ok: true, value: fixed });
      expect(fake.received).toHaveLength(2);
      expect(warn.mock.calls).toEqual([["author: resposta aceita com ressalva em title"]]);
      warn.mockRestore();
    });

    it("cancelar durante a correção não entrega a resposta", async () => {
      const abort = new AbortController();
      const fake = createFakeQuery([[resultMessage({ structured: fixed })], [{ hang: true }]]);
      const { promise } = start(fake, { advise, signal: abort.signal });
      await vi.waitFor(() => expect(fake.calls).toHaveLength(2));
      abort.abort();
      expect(await promise).toMatchObject({ ok: false });
    });
  });

  it("a correção que trava usa só parte do prazo do reparo", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [{ hang: true }], [resultMessage({ structured: fixed })]]);
    const { promise, runs } = start(fake, { timeoutMs: 400 });
    expect(await promise).toEqual({ ok: true, value: fixed });
    expect(runs).toEqual([expect.objectContaining({ errorKind: "invalid" }), expect.objectContaining({ errorKind: "timeout" }), expect.objectContaining({ outcome: "ok" })]);
  });

  it("no fim do prazo aproveita o rascunho que o modelo já tinha enviado", async () => {
    const fake = createFakeQuery([[rawToolUse("StructuredOutput", bad, "s1"), toolResultMessage("s1", "fora do formato", true), rawToolUse("StructuredOutput", fixed, "s2"), { hang: true }]]);
    const { promise, runs } = start(fake, { timeoutMs: 50 });
    expect(await promise).toEqual({ ok: true, value: fixed });
    expect(fake.calls).toHaveLength(1);
    expect(runs).toEqual([expect.objectContaining({ outcome: "error", errorKind: "timeout" })]);
  });

  it("no fim do prazo conserta por campo o rascunho recusado, sem pedir a resposta inteira de novo", async () => {
    const late = [rawToolUse("StructuredOutput", bad, "s1"), toolResultMessage("s1", "fora do formato", true), { hang: true as const }];
    const saved = createFakeQuery([[...late], [resultMessage({ structured: { campo_1: "curta" } })]]);
    expect(await start(saved, { timeoutMs: 50 }).promise).toEqual({ ok: true, value: fixed });

    const lost = createFakeQuery([[...late], [resultMessage({ structured: { campo_1: "ainda longa" } })]]);
    expect(await start(lost, { timeoutMs: 50 }).promise).toMatchObject({ ok: false, error: { kind: "timeout" } });
    expect(lost.received).toHaveLength(2);
  });

  it("no fim do prazo ignora a saída que o Claude Code não conseguiu ler e usa a anterior", async () => {
    const unparsed = rawToolUse("StructuredOutput", { __unparsedToolInput: { raw: '{"title": "Fil', len: 15045 } }, "s2");
    const saved = createFakeQuery([[rawToolUse("StructuredOutput", bad, "s1"), unparsed, { hang: true }], [resultMessage({ structured: { campo_1: "curta" } })]]);
    expect(await start(saved, { timeoutMs: 50 }).promise).toEqual({ ok: true, value: fixed });

    const lost = createFakeQuery([[unparsed, { hang: true }]]);
    expect(await start(lost, { timeoutMs: 50 }).promise).toMatchObject({ ok: false, error: { kind: "timeout" } });
    expect(lost.calls).toHaveLength(1);
  });

  it("cancelar com um rascunho já enviado não entrega nada", async () => {
    const fake = createFakeQuery([[rawToolUse("StructuredOutput", fixed, "s1"), { hang: true }]]);
    const controller = new AbortController();
    const { promise } = start(fake, { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    expect(await promise).toMatchObject({ ok: false, error: { message: "Cancelado." } });
  });

  it("cancelar durante a correção não abre o reenvio inteiro", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [{ hang: true }]]);
    const controller = new AbortController();
    const { promise, runs } = start(fake, { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    expect(await promise).toMatchObject({ ok: false, error: { message: "Cancelado." } });
    expect(fake.received).toHaveLength(2);
    expect(runs.at(-1)).toMatchObject({ outcome: "aborted" });
  });
});

describe("normalizeUrl", () => {
  it("tira hash e barra final e baixa o host", () => {
    expect(normalizeUrl("https://Exemplo.COM/a/#x")).toBe("https://exemplo.com/a");
    expect(normalizeUrl("https://exemplo.com/")).toBe("https://exemplo.com");
    expect(normalizeUrl("não é url")).toBe("não é url");
  });
});
