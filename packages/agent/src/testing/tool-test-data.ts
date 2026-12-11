import type { Card, Course, Lesson, RunRecord, TutorEvent } from "@tino/core";
import { DEFAULT_LIMITS } from "../config/limits.ts";
import { DEFAULT_MODELS } from "../config/models.config.ts";
import { createClaudeRuntime } from "../runtime/claude/claude-runtime.ts";
import type { QueryFn } from "../runtime/claude/query-fn.ts";
import type { ToolContext } from "../tools/tool-context.ts";
import { createMemoryIndex } from "./memory-index.ts";
import { createMemoryVault } from "./memory-vault.ts";

export function sampleLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "01-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura para consumidores de fila.",
    minutes: 15,
    exercise: {
      kind: "decidir",
      prompt: "Um serviço recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
      options: ["Nada, a fila garante entrega única", "Uma chave de idempotência", "Um lock global"],
      rubric: { expectedOption: 2, criteria: ["Cita reentrega"], explanation: "A fila garante pelo menos uma entrega." },
    },
    check: { question: "O que torna um consumidor idempotente?", answer: "Aplicar duas vezes deixa o mesmo estado." },
    explanation: "Texto da explicação.\n\n### Entrega ao menos uma vez\n\nDetalhe.",
    example: "Um exemplo com `código`.",
    ...overrides,
  };
}

export const sampleCards: Card[] = [
  { id: "idempotencia", kind: "selecao", prompt: "Qual chave torna um consumidor idempotente?", options: ["Timestamp", "Id da mensagem"], rubric: { expectedOption: 2, criteria: ["Cita o id da mensagem"] } },
  { id: "entrega", kind: "texto", prompt: "O que a fila garante sobre a entrega?", rubric: { criteria: ["Cita pelo menos uma entrega"] } },
  { id: "efeito", kind: "texto", prompt: "Por que reprocessar não pode cobrar duas vezes?", rubric: { criteria: ["Cita efeito colateral repetido"] } },
];

export const sampleDraftCards = sampleCards.map(({ kind: _kind, ...card }) => card);

export function sampleCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: "backend",
    title: "Backend em produção",
    goal: "Projetar serviços confiáveis",
    createdAt: "2026-11-01",
    description: "Curso de teste.",
    outline: [
      { id: "01-filas", title: "Filas" },
      { id: "02-cache", title: "Cache" },
      { id: "03-retries", title: "Retries" },
    ],
    ...overrides,
  };
}

export function largeStudyCatalog() {
  const courses = Array.from({ length: 24 }, (_, courseIndex) => {
    const number = courseIndex + 1;
    return sampleCourse({
      id: `curso-${number}`,
      title: `Sistemas de exemplo ${number}`,
      outline: Array.from({ length: 16 }, (_, lessonIndex) => ({
        id: `${String(lessonIndex + 1).padStart(2, "0")}-mensageria`,
        title: `Etapa ${lessonIndex + 1} de mensageria fictícia`,
        concepts: [{ id: `mensageria-${number}-${lessonIndex + 1}`, label: `Mensageria ${lessonIndex + 1}` }],
      })),
    });
  });
  return {
    courses,
    lessons: courses.flatMap((course) => course.outline.slice(0, 12).map(({ id, title }) => ({
      courseId: course.id,
      lesson: sampleLesson({ id, title }),
    }))),
  };
}

export function createTestContext(opts: { seed?: Parameters<typeof createMemoryVault>[0]; queryFn?: QueryFn; index?: Parameters<typeof createMemoryIndex>[0]; serialize?: ToolContext["serialize"] } = {}) {
  const { vault, writes } = createMemoryVault(opts.seed);
  const events: TutorEvent[] = [];
  const calls: Parameters<ToolContext["onCall"]>[0][] = [];
  const runs: RunRecord[] = [];
  const ctx: ToolContext = {
    vault,
    index: createMemoryIndex(opts.index),
    limits: structuredClone(DEFAULT_LIMITS),
    models: DEFAULT_MODELS,
    env: {},
    cwd: ".",
    now: () => new Date("2026-11-30T12:00:00-03:00"),
    runtime: createClaudeRuntime(opts.queryFn),
    serialize: opts.serialize ?? ((task) => task()),
    fetchTitle: async () => null,
    counters: new Map(),
    emit: (e) => void events.push(e),
    onCall: (c) => void calls.push(c),
    onRun: (r) => void runs.push(r),
    signal: new AbortController().signal,
    parentRunId: null,
    proposed: { draft: null },
  };
  return { ctx, writes, events, calls, runs };
}
