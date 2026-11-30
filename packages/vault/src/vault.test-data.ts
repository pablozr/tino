import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Course, Lesson, TodaySession } from "@study/core";

/** Pastas temporárias do sistema, apagadas por `cleanup()` (chamar no afterEach). */
export function createTempRoots() {
  const made: string[] = [];
  return {
    async make(): Promise<string> {
      const dir = await mkdtemp(join(tmpdir(), "study-vault-"));
      made.push(dir);
      return dir;
    },
    async cleanup(): Promise<void> {
      await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
    },
  };
}

export function sampleLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "03-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura para consumidores de fila.",
    prerequisites: ["02-consistencia"],
    minutes: 15,
    exercise: {
      kind: "decidir",
      prompt: "Um serviço de pagamentos recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
      options: ["Nada, a fila garante entrega única", "Uma chave de idempotência", "Um lock global"],
      rubric: { expectedOption: 2, criteria: ["Cita reentrega"], explanation: "A fila garante pelo menos uma entrega." },
    },
    check: { question: "O que torna um consumidor idempotente?", answer: "Aplicar a mesma mensagem duas vezes dá o mesmo estado." },
    explanation: "Texto da explicação.\n\n### Entrega ao menos uma vez\n\nDetalhe.",
    example: "Um exemplo com `código`.",
    ...overrides,
  };
}

export function sampleCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: "sistemas-distribuidos",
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
        status: "pending",
        lessonRef: { courseId: "sistemas-distribuidos", lessonId: "03-filas" },
      },
    ],
    ...overrides,
  };
}
