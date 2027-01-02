import type { QueryClient } from "@tanstack/react-query";
import type { LessonRef, NextStepItem, PreparationResponse } from "@tino/core";
import { preparationResponseSchema } from "@tino/core/api/response.schema.ts";
import { ApiError, getJson, postJson } from "../api/client.ts";
import { queryKeys, topicKeys } from "../api/query-keys.ts";

type PrepareStep = Extract<NextStepItem, { kind: "prepare_lesson" }>;
type Preparation = Pick<PrepareStep, "lessonRef" | "title" | "courseTitle"> & {
  state: "writing" | "done" | "failed";
  /** A frase do servidor, já no idioma do aluno; `null` quando a conexão caiu e ele não respondeu. */
  error: string | null;
};

// A escrita leva minutos e fica fora da tela, como os turnos da conversa: sair de Agora não a interrompe.
// O servidor segue sem esta janela: depois de recarregar, `/api/preparation` diz o que ainda roda.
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

const lessonPath = ({ courseId, lessonId }: LessonRef) => `/api/courses/${courseId}/lessons/${lessonId}/prepare`;
const none: PreparationResponse = { preparation: null };

export const preparationQuery = { queryKey: queryKeys.preparation, queryFn: () => getJson("/api/preparation", preparationResponseSchema) };

/** Uma consulta já a caminho traria de volta o que acabou de sair. */
async function clearSaved(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: queryKeys.preparation });
  queryClient.setQueryData(queryKeys.preparation, none);
}

/** O que mostrar quando o pedido falha: `null` deixa por conta do servidor, que segue escrevendo, já terminou ou guardou a falha. */
async function afterFailure(error: unknown, queryClient: QueryClient): Promise<Pick<Preparation, "state" | "error"> | null> {
  const message = error instanceof ApiError && error.code ? error.message : null;
  try {
    const { preparation } = await queryClient.fetchQuery({ ...preparationQuery, staleTime: 0, retry: false });
    if (preparation || message === null) return null;
  } catch {
    // Servidor fora do ar: fica a falha desta janela.
  }
  return { state: "failed", error: message };
}

/** Uma aula por vez: com outra sendo escrita, não faz nada. */
export async function prepareLesson({ lessonRef, title, courseTitle }: Pick<PrepareStep, "lessonRef" | "title" | "courseTitle">, queryClient: QueryClient) {
  if (controller) return;
  const abort = new AbortController();
  controller = abort;
  const preparation = { lessonRef, title, courseTitle, error: null };
  set({ ...preparation, state: "writing" });
  try {
    await postJson(lessonPath(lessonRef), {}, abort.signal);
    await clearSaved(queryClient);
    if (!abort.signal.aborted) set({ ...preparation, state: "done" });
  } catch (error) {
    if (!abort.signal.aborted) {
      const failure = await afterFailure(error, queryClient);
      if (!abort.signal.aborted) set(failure && { ...preparation, ...failure });
    }
  } finally {
    if (controller === abort) controller = null;
  }
  // Também depois de falhar ou cancelar: a aula pode ter sido gravada logo antes, ou o plano ter mudado.
  for (const queryKey of topicKeys.courses) void queryClient.invalidateQueries({ queryKey });
}

/** Tira da tela na hora e confere com o servidor: se o pedido não chegou, a aula volta a aparecer. */
async function clear(lessonRef: LessonRef, action: "stop" | "dismiss", queryClient: QueryClient) {
  set(null);
  await clearSaved(queryClient);
  await postJson(`${lessonPath(lessonRef)}/${action}`, {}).catch(() => {});
  await queryClient.invalidateQueries({ queryKey: queryKeys.preparation });
}

export function cancelPreparation(lessonRef: LessonRef, queryClient: QueryClient) {
  controller?.abort();
  controller = null;
  void clear(lessonRef, "stop", queryClient);
}

/** Dispensa a falha, que o servidor também guarda. */
export function dismissFailure(lessonRef: LessonRef, queryClient: QueryClient) {
  void clear(lessonRef, "dismiss", queryClient);
}

/** Tira da tela o que só esta janela sabe: o aviso de pronta, ou a falha que o servidor já desmentiu. */
export function dismissPreparation() {
  if (!controller) set(null);
}

/** Para os testes: larga o que houver, sem falar com o servidor. */
export function resetPreparation() {
  controller?.abort();
  controller = null;
  set(null);
}

export function sameLesson(a: LessonRef, b: LessonRef) {
  return a.courseId === b.courseId && a.lessonId === b.lessonId;
}
