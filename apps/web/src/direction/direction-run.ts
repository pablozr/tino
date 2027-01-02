import type { QueryClient } from "@tanstack/react-query";
import type { ChooseDirectionRequest, DirectionBrief, ResearchDirectionRequest } from "@tino/core";
import { researchDirectionRequestSchema } from "@tino/core/api/api.schema.ts";
import { directionsResponseSchema } from "@tino/core/api/response.schema.ts";
import { z } from "zod";
import { ApiError, getJson, postJson } from "../api/client.ts";
import { queryKeys, topicKeys } from "../api/query-keys.ts";
import { prepareLesson } from "../today/preparation.ts";
import { keepDraft, readDraft } from "../tutor/draftStore.ts";

/** O que a pessoa está escrevendo; `minutes` e os opcionais ainda como texto do campo. */
type BriefDraft = { work: string; goal: string; weighs: string; weeklyMinutes: string; region: string; clue: string };
type Form = { step: number; review: boolean; draft: BriefDraft };
type Task = { kind: "research"; brief: DirectionBrief; review: ResearchDirectionRequest["review"] } | { kind: "choose"; name: string; directionId: string; title: string };
type Run = Task & {
  state: "running" | "failed";
  /** A frase do servidor, já no idioma da pessoa; `null` quando a conexão caiu e ele não respondeu. */
  error: string | null;
};

/** O passo da conferência: o texto que sai, antes do clique. */
export const consentStep = 4;
const storageKey = "tino.rumo-pesquisa";
/** Rascunho das respostas, antes e depois do clique em Pesquisar. */
const formKey = "rumo";
const storedFormSchema = z.object({
  step: z.int().min(0).max(consentStep),
  review: z.boolean(),
  draft: z.object({ work: z.string(), goal: z.string(), weighs: z.string(), weeklyMinutes: z.string(), region: z.string(), clue: z.string() }),
});

/** Guarda o pedido enquanto a pesquisa não termina; `null` apaga. Sem armazenamento, a tela só não lembra. */
function remember(task: ResearchDirectionRequest | null) {
  try {
    if (task) sessionStorage.setItem(storageKey, JSON.stringify(task));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Ausente, bloqueado ou cheio.
  }
}

function toDraft(from: DirectionBrief | null, weeklyMinutes: number | null): BriefDraft {
  const minutes = from?.weeklyMinutes ?? weeklyMinutes;
  return { work: from?.work ?? "", goal: from?.goal ?? "", weighs: from?.weighs ?? "", weeklyMinutes: minutes === null ? "" : String(minutes), region: from?.region ?? "", clue: from?.clue ?? "" };
}

function restoreForm(): Form | null {
  try {
    return storedFormSchema.parse(JSON.parse(readDraft(formKey)));
  } catch {
    // Sem rascunho, ou com conteúdo que não serve.
    return null;
  }
}

/** Recarregar cancela a pesquisa no servidor: o texto volta para a conferência, e só um clique pesquisa de novo. */
function restore(): { form: Form | null; run: Run | null; interrupted: boolean } {
  const form = restoreForm();
  try {
    const stored = researchDirectionRequestSchema.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? "null"));
    if (stored.success) {
      const { brief, review } = stored.data;
      return { form: form ?? { step: consentStep, review: review !== null, draft: toDraft(brief, null) }, run: null, interrupted: true };
    }
  } catch {
    // Conteúdo que não é JSON ou armazenamento indisponível.
  }
  remember(null);
  return { form, run: null, interrupted: false };
}

// Fora da tela, como a escrita da aula: sair de Rumo não perde as respostas nem interrompe a pesquisa.
let current = restore();
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<typeof current>) {
  if (next.form !== undefined) keepDraft(formKey, next.form ? JSON.stringify(next.form) : "");
  current = { ...current, ...next };
  for (const listener of listeners) listener();
}

export function subscribeDirectionRun(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function getDirectionRun() {
  return current;
}

/** O que recarregar a página faz com este módulo. */
export function reloadDirectionRun() {
  controller = null;
  current = restore();
}

/** Abre as perguntas (`step` 0 a 3) ou a conferência do texto (4). Um rumo anterior já vem respondido. */
export function openForm(step: number, review: boolean, from: DirectionBrief | null, weeklyMinutes: number | null) {
  remember(null);
  set({ form: { step, review, draft: toDraft(from, weeklyMinutes) }, interrupted: false });
}

export function updateForm(change: Partial<BriefDraft>, step?: number) {
  const { form } = current;
  if (form) set({ form: { ...form, step: step ?? form.step, draft: { ...form.draft, ...change } } });
}

export function closeForm() {
  remember(null);
  set({ form: null, interrupted: false });
}

/** Uma por vez: com outra em andamento, não faz nada. Só roda por clique, e nunca repete sozinha. */
async function run(task: Task, queryClient: QueryClient, work: (signal: AbortSignal) => Promise<void>) {
  if (controller) return;
  const abort = new AbortController();
  controller = abort;
  set({ run: { ...task, state: "running", error: null }, interrupted: false });
  let failure: { error: string | null } | null = null;
  try {
    await work(abort.signal);
  } catch (error) {
    failure = { error: error instanceof ApiError && error.code ? error.message : null };
  }
  // A lista nova chega antes de o aviso sair. Também depois de falhar: parte da escolha pode ter sido gravada.
  await Promise.all([...topicKeys.courses, ...topicKeys.plan].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  if (controller !== abort) return;
  controller = null;
  if (!failure) remember(null);
  set(failure ? { run: { ...task, state: "failed", ...failure } } : { run: null, form: null });
}

export function startResearch(brief: DirectionBrief, review: ResearchDirectionRequest["review"], queryClient: QueryClient) {
  const body: ResearchDirectionRequest = { brief, review };
  if (!controller) remember(body);
  return run({ kind: "research", brief, review }, queryClient, (signal) => postJson("/api/directions/research", body, signal));
}

/** Cria o estudo e o põe em foco; a aula 1 segue no preparo que Agora já mostra. Repetir retoma de onde parou. */
export function startChoice(choice: { name: string; directionId: string; title: string }, queryClient: QueryClient) {
  const body: ChooseDirectionRequest = { directionId: choice.directionId };
  remember(null);
  return run({ kind: "choose", ...choice }, queryClient, async (signal) => {
    await postJson(`/api/directions/${choice.name}/choose`, body, signal);
    const { current: chosen } = await queryClient.fetchQuery({ queryKey: queryKeys.directions, staleTime: 0, queryFn: () => getJson("/api/directions", directionsResponseSchema) });
    const lesson = chosen?.steps?.firstLesson;
    if (signal.aborted || !chosen?.chosen || !lesson) return;
    void prepareLesson({ lessonRef: { courseId: chosen.chosen.courseId, lessonId: lesson.lessonId }, title: lesson.title, courseTitle: choice.title }, queryClient);
  });
}

/** Para o que está rodando, ou tira da tela a falha. As respostas ficam para editar. */
export function cancelDirectionRun() {
  controller?.abort();
  controller = null;
  set({ run: null });
}

export function resetDirectionRun() {
  cancelDirectionRun();
  closeForm();
}
