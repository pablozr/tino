import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Course, Lesson, TodaySession } from "@tino/core";
import { it } from "vitest";
import type { TestContext } from "vitest";

type TempRoots = {
  make(): Promise<string>;
  onCleanup(close: () => void): void;
};

/** Mesmo se o Vitest marcar timeout, o finally espera o corpo parar de usar as pastas. */
export function vaultTest(name: string, run: (roots: TempRoots, context: TestContext) => Promise<void>, timeoutMs?: number) {
  it(name, async (context) => {
    const made: string[] = [];
    const closers: (() => void)[] = [];
    try {
      await run({
        async make() {
          const dir = await mkdtemp(join(tmpdir(), "study-vault-"));
          made.push(dir);
          return dir;
        },
        onCleanup(close) {
          closers.push(close);
        },
      }, context);
    } finally {
      try {
        for (const close of closers.reverse()) close();
      } finally {
        const results = await Promise.allSettled(made.map((dir) => rm(dir, {
          recursive: true, force: true, maxRetries: 4, retryDelay: 30,
        })));
        const failures = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
        if (failures.length) throw new AggregateError(failures, "Falha ao limpar as pastas do teste do cofre.");
      }
    }
  }, timeoutMs);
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
