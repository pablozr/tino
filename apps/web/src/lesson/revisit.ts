import type { LessonRef, NextStepItem } from "@tino/core";
import { readProgress } from "./step-progress.ts";

type Revisit = Extract<NextStepItem, { kind: "revisit_lesson" }>;

// Reler não deixa resposta nenhuma: o servidor não fica sabendo, e sem esta marca o pedido não teria fim.
const storageKey = (ref: LessonRef) => `tino.lesson.revisited:${ref.courseId}/${ref.lessonId}`;
/** Com o armazenamento bloqueado, a marca vale até a janela fechar. */
const memory = new Map<string, number>();

/** O aluno releu a aula ou preferiu seguir. Vale até um erro mais novo que `wrongAt`. */
export function markRevisited(ref: LessonRef, wrongAt?: string) {
  // Um erro com a data adiante do relógio também precisa se resolver.
  const at = Math.max(Date.now(), wrongAt === undefined ? 0 : Date.parse(wrongAt));
  try {
    localStorage.setItem(storageKey(ref), String(at));
  } catch {
    memory.set(storageKey(ref), at);
  }
}

function revisitedAt(ref: LessonRef): number {
  const key = storageKey(ref);
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(key)) || 0;
  } catch {
    // Vale a cópia em memória.
  }
  return Math.max(stored, memory.get(key) ?? 0);
}

/** O pedido para reler acabou: a aula foi reaberta depois do erro, ou a aula nova já está em andamento. */
export function revisitSettled(base: LessonRef, wrongAt: string, next: LessonRef): boolean {
  return revisitedAt(base) >= Date.parse(wrongAt) || Object.keys(readProgress(next)).length > 0;
}

/** O passo que vale neste navegador: com a releitura resolvida, a aula nova que esperava por ela. */
export function settleRevisit<T extends { kind: string }>(step: T): T | Revisit["before"] {
  const item: { kind: string } = step;
  return isRevisit(item) && revisitSettled(item.lessonRef, item.reason.wrongAt, item.before.lessonRef) ? item.before : step;
}

function isRevisit(step: { kind: string }): step is Revisit {
  return step.kind === "revisit_lesson";
}
