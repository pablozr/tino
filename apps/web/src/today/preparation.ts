import type { QueryClient } from "@tanstack/react-query";
import type { LessonRef, NextStepItem } from "@tino/core";
import { ApiError, postJson } from "../api/client.ts";
import { topicKeys } from "../api/query-keys.ts";

type PrepareStep = Extract<NextStepItem, { kind: "prepare_lesson" }>;
type Preparation = Pick<PrepareStep, "lessonRef" | "title" | "courseTitle"> & {
  state: "writing" | "done" | "failed";
  /** A frase do servidor, já no idioma do aluno; `null` quando a conexão caiu e ele não respondeu. */
  error: string | null;
};

// A escrita leva minutos e fica fora da tela, como os turnos da conversa: sair de Agora não a interrompe.
let current: Preparation | null = null;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function set(next: Preparation | null) {
  current = next;
  for (const listener of listeners) listener();
}

export function subscribePreparation(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function getPreparation() {
  return current;
}

const storageKey = "tino.aula-em-escrita";
const storedAs = (ref: LessonRef) => `${ref.courseId}/${ref.lessonId}`;

/** A aula que está sendo escrita, para avisar depois de recarregar; `null` apaga. */
function remember(ref: LessonRef | null) {
  try {
    if (ref) sessionStorage.setItem(storageKey, storedAs(ref));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Ausente, bloqueado ou cheio: só não há o aviso.
  }
}

/** Recarregar cancelou a escrita desta aula. */
export function wasInterrupted(ref: LessonRef) {
  try {
    return !controller && sessionStorage.getItem(storageKey) === storedAs(ref);
  } catch {
    return false;
  }
}

/** Uma aula por vez: com outra sendo escrita, não faz nada. */
export async function prepareLesson({ lessonRef, title, courseTitle }: Pick<PrepareStep, "lessonRef" | "title" | "courseTitle">, queryClient: QueryClient) {
  if (controller) return;
  const abort = new AbortController();
  controller = abort;
  const preparation = { lessonRef, title, courseTitle, error: null };
  remember(lessonRef);
  set({ ...preparation, state: "writing" });
  try {
    await postJson(`/api/courses/${lessonRef.courseId}/lessons/${lessonRef.lessonId}/prepare`, {}, abort.signal);
    if (!abort.signal.aborted) {
      remember(null);
      set({ ...preparation, state: "done" });
    }
  } catch (error) {
    const sentence = error instanceof ApiError && error.code ? error.message : null;
    // Sem frase do servidor pode ser a página recarregando: a marca fica.
    if (!abort.signal.aborted) {
      if (sentence) remember(null);
      set({ ...preparation, state: "failed", error: sentence });
    }
  } finally {
    if (controller === abort) controller = null;
  }
  // Também depois de falhar ou cancelar: a aula pode ter sido gravada logo antes, ou o plano ter mudado.
  for (const queryKey of topicKeys.courses) void queryClient.invalidateQueries({ queryKey });
}

export function cancelPreparation() {
  if (!controller) return;
  controller.abort();
  controller = null;
  remember(null);
  set(null);
}

/** Tira da tela o aviso de pronta ou de falha; a escrita em andamento só sai com `cancelPreparation`. */
export function dismissPreparation() {
  if (!controller) set(null);
}

export function sameLesson(a: LessonRef, b: LessonRef) {
  return a.courseId === b.courseId && a.lessonId === b.lessonId;
}
