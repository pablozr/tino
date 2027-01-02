import type { Card, Course, Lesson, RunRecord, TutorEvent } from "@tino/core";
import type { z } from "zod";
import type { lessonDraftSchema } from "../agents/author/author-schemas.ts";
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
  {
    id: "idempotencia",
    kind: "selecao",
    prompt: "Qual chave torna um consumidor idempotente?",
    options: ["Timestamp", "Id da mensagem"],
    rubric: { expectedOption: 2, criteria: ["Cita o id da mensagem"], misconceptions: [{ option: 1, id: "hora-como-chave", label: "A hora identifica a mensagem" }], explanation: "O timestamp muda a cada entrega; o id não." },
    variant: { prompt: "E num envio de e-mail?", options: ["Id do pedido", "Hora do envio"], rubric: { expectedOption: 1, criteria: ["Cita o pedido"], misconceptions: [{ option: 2, id: "hora-como-chave", label: "A hora identifica a mensagem" }], explanation: "A hora muda na reentrega." } },
  },
  {
    id: "entrega",
    kind: "texto",
    prompt: "O que a fila garante sobre a entrega?",
    rubric: { criteria: ["Cita pelo menos uma entrega"], explanation: "Sem aviso, ela entrega de novo." },
    variant: { prompt: "E se o aviso se perder?", rubric: { criteria: ["Cita nova entrega"], explanation: "A fila não viu o aviso." } },
  },
  {
    id: "efeito",
    kind: "texto",
    prompt: "Por que reprocessar não pode cobrar duas vezes?",
    rubric: { criteria: ["Cita efeito colateral repetido"], explanation: "A cobrança já aconteceu na primeira entrega." },
    variant: { prompt: "E numa baixa de estoque?", rubric: { criteria: ["Cita baixa repetida"], explanation: "O estoque cairia duas vezes." } },
  },
];

const stepCheck = (correct: number) => ({
  question: "O consumidor cai antes do aviso. O que acontece?",
  options: ["Nova entrega", "Mensagem perdida", "Fila parada"].map((text, i) => (i === correct ? { text, correct: true } : { text, correct: false, repair: "Sem aviso, a fila guarda a mensagem." })),
  why: "A fila só apaga a mensagem depois do aviso.",
});

/** Rascunho que passa em todas as regras do autor. */
export function sampleDraft(overrides: Partial<Lesson> = {}): z.infer<typeof lessonDraftSchema> {
  const { id: _id, exercise, ...lesson } = sampleLesson({ concepts: ["idempotencia"], ...overrides });
  const draftCards = sampleCards.map(({ kind: _kind, rubric, variant, ...card }) => ({
    ...card,
    rubric: { ...rubric, explanation: rubric.explanation! },
    variant: { ...variant!, rubric: { ...variant!.rubric, explanation: variant!.rubric.explanation! } },
  }));
  return {
    ...lesson,
    concepts: lesson.concepts!,
    exercise: { ...exercise, answerLabel: "Por quê?", rubric: { ...exercise.rubric, misconceptions: [{ option: 1, id: "entrega-unica", label: "A fila entrega uma vez só" }, { option: 3, id: "lock-resolve", label: "Um lock evita a repetição" }], explanation: exercise.rubric.explanation! } },
    steps: [{ id: "aviso", title: "O aviso", text: "Sem aviso, a fila entrega de novo.", check: stepCheck(0), secondCase: stepCheck(2) }],
    cards: draftCards,
  };
}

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
    lessonPreviews: { turn: 1, shown: new Map() },
  };
  return { ctx, writes, events, calls, runs };
}
