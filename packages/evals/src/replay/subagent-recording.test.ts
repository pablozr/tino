import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import type { QueryFn } from "@tino/agent";
import { subagentRecordingSchema } from "@tino/core";
import type { SubagentRecording } from "@tino/core";
import { loadCases } from "../cases/load-cases.ts";
import { runCase } from "../run/run-case.ts";
import { sampleLesson } from "../testing/eval.test-data.ts";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { SUBAGENT_PROMPTS, withSubagentRecording } from "./subagent-recording.ts";

const evalsDir = join(import.meta.dirname, "..", "..");
const systemPrompts = { "author-course": "SISTEMA CURSO", "author-lesson": "SISTEMA AULA", "discover-topics": "SISTEMA PESQUISA" };
const fingerprints = { author: "fp-author", research: "fp-research" };
const draft = { title: "x" };
const call = { prompt: "author-lesson" as const, fingerprint: "fp-author", model: DEFAULT_MODELS.author, messages: [{ type: "result", subtype: "success", is_error: false, num_turns: 1, total_cost_usd: 0.5, modelUsage: { m: {} }, permission_denials: [], structured_output: draft }] };
const recording = (calls: SubagentRecording["calls"]): SubagentRecording => ({ caseId: "c", recordedAt: "2026-12-10T09:00:00.000Z", calls });

/** Conta as chamadas que chegam ao queryFn de dentro. */
function counting(scripts: Parameters<typeof createFakeQueryFn>[0]) {
  const fake = createFakeQueryFn(scripts);
  const seen: unknown[] = [];
  const queryFn: QueryFn = (args) => {
    seen.push(args.options.systemPrompt);
    return fake(args);
  };
  return { queryFn, seen };
}

async function drain(queryFn: QueryFn, systemPrompt: string) {
  const messages = [];
  for await (const message of queryFn({ prompt: "oi", options: { systemPrompt, cwd: "/tmp/vault" }, tools: { call: async () => ({ ok: true, text: "" }) } })) messages.push(message as unknown as Record<string, unknown>);
  return messages;
}

const wrap = (inner: QueryFn, rec: SubagentRecording | null, models = DEFAULT_MODELS) => withSubagentRecording(inner, { recording: rec, systemPrompts, fingerprints, models });

describe("withSubagentRecording", () => {
  it("sem gravação vai ao inner e guarda a chamada sanitizada com a saída estruturada", async () => {
    const inner = counting([[{ result: "success", structured: draft }]]);
    const wrapped = wrap(inner.queryFn, null);
    await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
    expect(inner.seen).toHaveLength(1);
    expect(wrapped.replayed).toEqual([]);
    expect(wrapped.calls).toHaveLength(1);
    expect(wrapped.calls[0]).toMatchObject({ prompt: "author-lesson", fingerprint: "fp-author", model: DEFAULT_MODELS.author });
    expect(wrapped.calls[0]?.messages.find((message) => message["type"] === "result")).toMatchObject({ structured_output: draft });
    expect(subagentRecordingSchema.safeParse(recording(wrapped.calls)).success).toBe(true);
  });

  it("reproduz uma gravação válida sem chamar o inner e com custo zero", async () => {
    const inner = counting([]);
    const wrapped = wrap(inner.queryFn, recording([call]));
    const messages = await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
    expect(inner.seen).toEqual([]);
    expect(messages[0]).toMatchObject({ type: "result", total_cost_usd: 0, modelUsage: {}, structured_output: draft });
    expect(wrapped.replayed).toEqual(["author-lesson"]);
  });

  it("fingerprint ou modelo diferente vai ao vivo", async () => {
    for (const rec of [recording([{ ...call, fingerprint: "outro" }]), recording([call])]) {
      const inner = counting([[{ result: "success", structured: draft }]]);
      const models = rec.calls[0]?.fingerprint === "outro" ? DEFAULT_MODELS : { ...DEFAULT_MODELS, author: DEFAULT_MODELS.author === "haiku" ? "sonnet" : "haiku" } as typeof DEFAULT_MODELS;
      const wrapped = wrap(inner.queryFn, rec, models);
      await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
      expect(inner.seen).toHaveLength(1);
      expect(wrapped.replayed).toEqual([]);
    }
  });

  it("prompt desconhecido passa direto", async () => {
    const inner = counting([[{ text: "oi" }]]);
    const wrapped = wrap(inner.queryFn, recording([call]));
    await drain(wrapped.queryFn, "outro sistema");
    expect(inner.seen).toEqual(["outro sistema"]);
    expect(wrapped.calls).toEqual([]);
  });

  it("duas chamadas de aula consomem as duas gravadas em ordem e a terceira vai ao vivo", async () => {
    const second = { ...call, messages: [{ ...call.messages[0], structured_output: { title: "y" } }] };
    const inner = counting([[{ result: "success", structured: draft }]]);
    const wrapped = wrap(inner.queryFn, recording([call, second]));
    const first = await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
    const next = await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
    await drain(wrapped.queryFn, systemPrompts["author-lesson"]);
    expect(first[0]).toMatchObject({ structured_output: draft });
    expect(next[0]).toMatchObject({ structured_output: { title: "y" } });
    expect(inner.seen).toHaveLength(1);
    expect(wrapped.replayed).toEqual(["author-lesson", "author-lesson"]);
    expect(wrapped.calls).toHaveLength(3);
  });

  it("lista os nomes de prompt que reconhece", () => {
    expect(SUBAGENT_PROMPTS).toEqual(["author-course", "author-lesson", "discover-topics"]);
  });
});

describe("gravar e reproduzir o autor de ponta a ponta", () => {
  const { id: _id, ...base } = sampleLesson({ id: "03-filas" });
  const cards = [
    { id: "idempotencia", kind: "selecao", prompt: "Qual chave torna um consumidor idempotente?", options: ["Timestamp", "Id da mensagem"], rubric: { expectedOption: 2, criteria: ["Cita o id da mensagem"] } },
    { id: "entrega", kind: "texto", prompt: "O que a fila garante sobre a entrega?", rubric: { criteria: ["Cita pelo menos uma entrega"] } },
    { id: "efeito", kind: "texto", prompt: "Por que reprocessar não pode cobrar duas vezes?", rubric: { criteria: ["Cita efeito colateral repetido"] } },
  ];
  const lessonDraft = { ...base, cards };
  const orientador = [{ tool: "author_lesson", input: { courseId: "sistemas-distribuidos", lessonId: "03-filas", brief: "filas e idempotência" } }, { text: "Escrevi a aula 03." }];

  it("a primeira rodada grava a aula e a segunda a reproduz sem chamar o autor", async () => {
    const kase = (await loadCases({ casesDir: join(evalsDir, "cases"), fixturesDir: join(evalsDir, "fixtures", "vaults") })).find((candidate) => candidate.id === "authoring-write-planned-lesson");
    if (!kase) throw new Error("caso authoring-write-planned-lesson não existe");
    const promptsDir = join(evalsDir, "..", "agent", "src", "prompts");
    const read = async (name: string) => (await readFile(join(promptsDir, `${name}.system.md`), "utf8")).replace(/\r\n/g, "\n").trimEnd();
    const prompts = { "author-course": await read("author-course"), "author-lesson": await read("author-lesson"), "discover-topics": await read("discover-topics") };
    const fixturesDir = join(evalsDir, "fixtures", "vaults");
    const run = (inner: QueryFn, rec: SubagentRecording | null) => {
      const wrapped = withSubagentRecording(inner, { recording: rec, systemPrompts: prompts, fingerprints, models: DEFAULT_MODELS });
      return { wrapped, result: runCase({ kase, trials: 1, fixturesDir, models: DEFAULT_MODELS, queryFnFor: () => wrapped.queryFn, env: {} }) };
    };

    const live = counting([orientador, [{ result: "success", structured: lessonDraft }]]);
    const first = run(live.queryFn, null);
    expect((await first.result).trials[0]?.status).toBe("passed");
    expect(live.seen).toHaveLength(2);
    expect(first.wrapped.replayed).toEqual([]);

    const recorded = subagentRecordingSchema.parse(recording(first.wrapped.calls));
    const again = counting([orientador]);
    const second = run(again.queryFn, recorded);
    expect((await second.result).trials[0]?.status).toBe("passed");
    expect(again.seen).toHaveLength(1);
    expect(second.wrapped.replayed).toEqual(["author-lesson"]);
  });
});
