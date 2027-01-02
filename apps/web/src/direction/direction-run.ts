import type { QueryClient } from "@tanstack/react-query";
import type { ChooseDirectionRequest, DirectionBrief, DirectionsResponse, ResearchDirectionRequest } from "@tino/core";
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

/** A pesquisa pedida nesta aba e o rumo mais novo de antes dela: um mais novo que ele é o resultado. */
const sentSchema = z.object({ request: researchDirectionRequestSchema, before: z.string().nullable() });
type Sent = z.infer<typeof sentSchema>;

/** Guarda o pedido enquanto a pesquisa não termina, mesmo com o Tino fechado; `null` apaga. Sem armazenamento, a tela só não lembra. */
function remember(sent: Sent | null) {
  current = { ...current, sent };
  try {
    if (sent) localStorage.setItem(storageKey, JSON.stringify(sent));
    else localStorage.removeItem(storageKey);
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

type State = { form: Form | null; run: Run | null; sent: Sent | null; interrupted: boolean };
const empty: State = { form: null, run: null, sent: null, interrupted: false };

function restoreSent(): Sent | null {
  try {
    return sentSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? ""));
  } catch {
    // Nada guardado, ou com conteúdo que não serve.
    return null;
  }
}

/** Com uma pesquisa pedida antes de recarregar, as respostas esperam o servidor dizer o que houve com ela (`settleSent`). */
function restore() {
  const sent = restoreSent();
  remember(sent);
  current = { ...empty, sent, form: sent ? null : restoreForm() };
}

// Fora da tela, como a escrita da aula: sair de Rumo não perde as respostas nem interrompe a pesquisa.
let current = empty;
restore();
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
  restore();
}

/** Abre as perguntas (`step` 0 a 3) ou a conferência do texto (4). Um rumo anterior já vem respondido. */
export function openForm(step: number, review: boolean, from: DirectionBrief | null, weeklyMinutes: number | null) {
  remember(null);
  set({ form: { step, review, draft: toDraft(from, weeklyMinutes) }, interrupted: false });
}

const sentForm = ({ request }: Sent): Form => ({ step: consentStep, review: request.review !== null, draft: toDraft(request.brief, null) });

/** O servidor não trabalha mais no pedido desta aba: ou o rumo novo chegou, ou ele caiu no meio e as respostas voltam. */
export function settleSent(latest: string | null) {
  const { sent, form } = current;
  if (!sent) return;
  const done = latest !== null && latest !== sent.before;
  if (done || form) {
    remember(null);
    return set(done ? { form: null } : {});
  }
  // O pedido segue guardado até pesquisar de novo ou desistir: fechar o Tino outra vez não perde as respostas.
  set({ sent: null, form: restoreForm() ?? sentForm(sent), interrupted: true });
}

export function updateForm(change: Partial<BriefDraft>, step?: number) {
  const { form } = current;
  if (form) set({ form: { ...form, step: step ?? form.step, draft: { ...form.draft, ...change } } });
}

export function closeForm() {
  remember(null);
  set({ form: null, interrupted: false });
}

/** O servidor terminou o pedido mesmo sem conseguir responder a esta janela? */
function finished(task: Task, before: DirectionsResponse | undefined, after: DirectionsResponse): boolean {
  if (task.kind === "research") return after.latest !== null && after.latest.name !== before?.latest?.name;
  return after.current?.name === task.name && after.current.chosen?.directionId === task.directionId && after.current.steps?.course === true;
}

/** Uma por vez: com outra em andamento, não faz nada. Só roda por clique, e nunca repete sozinha. */
async function run(task: Task, queryClient: QueryClient, work: (signal: AbortSignal) => Promise<void>) {
  if (controller) return;
  const abort = new AbortController();
  controller = abort;
  const before = queryClient.getQueryData<DirectionsResponse>(queryKeys.directions);
  if (task.kind === "research") remember({ request: { brief: task.brief, review: task.review }, before: before?.latest?.name ?? null });
  else remember(null);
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
  const after = queryClient.getQueryState<DirectionsResponse>(queryKeys.directions);
  if (failure && after?.status === "success" && after.data) {
    // O servidor guardou a falha ou segue trabalhando: a tela passa a mostrar o que ele diz.
    if (after.data.run) return set({ run: null, ...(failure.error === null && { form: null }) });
    if (failure.error === null && finished(task, before, after.data)) failure = null;
  }
  if (!failure) remember(null);
  set(failure ? { run: { ...task, state: "failed", ...failure } } : { run: null, form: null });
}

export function startResearch(brief: DirectionBrief, review: ResearchDirectionRequest["review"], queryClient: QueryClient) {
  const body: ResearchDirectionRequest = { brief, review };
  return run({ kind: "research", brief, review }, queryClient, (signal) => postJson("/api/directions/research", body, signal));
}

/** Cria o estudo e o põe em foco; a aula 1 segue no preparo que Agora já mostra. Repetir retoma de onde parou. */
export function startChoice(choice: { name: string; directionId: string; title: string }, queryClient: QueryClient) {
  const body: ChooseDirectionRequest = { directionId: choice.directionId };
  return run({ kind: "choose", ...choice }, queryClient, async (signal) => {
    await postJson(`/api/directions/${choice.name}/choose`, body, signal);
    const { current: chosen } = await queryClient.fetchQuery({ queryKey: queryKeys.directions, staleTime: 0, queryFn: () => getJson("/api/directions", directionsResponseSchema) });
    const lesson = chosen?.steps?.firstLesson;
    if (signal.aborted || !chosen?.chosen || !lesson) return;
    void prepareLesson({ lessonRef: { courseId: chosen.chosen.courseId, lessonId: lesson.lessonId }, title: lesson.title, courseTitle: choice.title }, queryClient);
  });
}

/** Tira da tela na hora e confere com o servidor: se o pedido não chegou, volta a aparecer. As respostas ficam para editar. */
async function clear(action: "stop" | "dismiss", queryClient: QueryClient) {
  controller?.abort();
  controller = null;
  const { sent, form } = current;
  remember(null);
  set({ run: null, form: form ?? (sent && sentForm(sent)) });
  // Uma consulta já a caminho traria de volta o que acabou de sair.
  await queryClient.cancelQueries({ queryKey: queryKeys.directions });
  queryClient.setQueryData<DirectionsResponse>(queryKeys.directions, (data) => data && { ...data, run: undefined });
  await postJson(`/api/directions/${action}`, {}).catch(() => {});
  await queryClient.invalidateQueries({ queryKey: queryKeys.directions });
}

export function cancelDirectionRun(queryClient: QueryClient) {
  return clear("stop", queryClient);
}

/** Tira a falha, que o servidor também guarda. */
export function dismissDirectionFailure(queryClient: QueryClient) {
  return clear("dismiss", queryClient);
}

/** A falha desta janela não vale mais: o servidor está trabalhando. Com a conexão perdida, as respostas já foram enviadas. */
export function dropLostRun() {
  const { run: local, form } = current;
  if (local?.state === "failed") set({ run: null, form: local.error === null ? null : form });
}

export function resetDirectionRun() {
  controller?.abort();
  controller = null;
  remember(null);
  set(empty);
}
