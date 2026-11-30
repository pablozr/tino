import type { Course, DiscoveryEntry, Lesson, TodaySession } from "@tino/core";

export function sampleLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "03-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura para consumidores de fila.",
    minutes: 15,
    exercise: {
      kind: "decidir",
      prompt: "Um serviço de pagamentos recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
      options: ["Nada, a fila garante entrega única", "Uma chave de idempotência", "Um lock global"],
      rubric: { expectedOption: 2, criteria: ["Cita reentrega"], explanation: "SEGREDO-DA-RUBRICA" },
    },
    check: { question: "O que torna um consumidor idempotente?", answer: "SEGREDO-DA-RESPOSTA" },
    explanation: "Texto da explicação.\n\n### Entrega ao menos uma vez\n\nDetalhe.",
    example: "Um exemplo com `código`.",
    ...overrides,
  };
}

export function sampleDiscovery(overrides: Partial<DiscoveryEntry> = {}): DiscoveryEntry {
  const source = (n: number) => ({ title: `Fonte ${n}`, url: `https://www.anthropic.com/engineering/f-${n}`, kind: "anchor" as const, note: "Explica a técnica." });
  const proposal = (title: string) => ({
    title,
    why: "Serve para quem avalia agentes em produção.",
    whatYouWillLearn: ["Montar um conjunto de casos", "Escolher graders", "Ler regressões"],
    level: "intermediário" as const,
    sources: [source(1), source(2)],
  });
  return {
    date: "2026-11-30",
    topic: "Avaliação de agentes",
    brief: "Sinto falta de uma forma de medir se o agente melhorou.",
    proposals: [proposal("Evals para agentes"), proposal("Juízes de LLM")],
    ...overrides,
  };
}

export function sampleCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: "sistemas",
    title: "Sistemas distribuídos",
    goal: "Projetar serviços que toleram falhas.",
    createdAt: "2026-11-30",
    outline: [
      { id: "03-filas", title: "Filas e idempotência", minutes: 15 },
      { id: "04-outbox", title: "Outbox" },
    ],
    description: "Curso de exemplo.",
    ...overrides,
  };
}

export function sampleSession(date = "2026-11-30", overrides: Partial<TodaySession> = {}): TodaySession {
  return {
    version: 1,
    date,
    source: "fallback",
    rationale: "Continuar o curso.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      {
        id: "lesson-1",
        kind: "lesson",
        title: "Filas e idempotência",
        minutes: 15,
        status: "done",
        lessonRef: { courseId: "sistemas", lessonId: "03-filas" },
      },
    ],
    ...overrides,
  };
}
