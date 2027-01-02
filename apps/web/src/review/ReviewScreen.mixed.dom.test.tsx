// @vitest-environment happy-dom
// Card 501: a revisão misturada e a repetição de treino dos cartões errados.
import type { AnswerCardRequest, Assessment, LearningChanges, ReviewItem, TodayResponse } from "@tino/core";
import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { ReviewScreen } from "./ReviewScreen.tsx";

type Card = ReviewItem["cards"][number];
const choice = (id: string, prompt: string): Card => ({ id, kind: "selecao", prompt, options: ["Certa resposta", "Errada resposta"], status: "pending" });
const written = (id: string, prompt: string): Card => ({ id, kind: "texto", prompt, status: "pending" });
const item = (courseId: string, lessonId: string, name: string, cards: Card[]): ReviewItem => ({
  id: `review-${courseId}-${lessonId}`, kind: "review", title: `Revisão: ${name}`, minutes: 3, status: "pending", lessonRef: { courseId, lessonId }, cards,
});
// Os mesmos ids de cartão nas duas aulas: cartão é identificado por aula e id.
const filas = item("sd", "02-filas", "Filas", [choice("c1", "Pergunta F1"), choice("c2", "Pergunta F2")]);
const cache = item("sd", "03-cache", "Cache", [choice("c1", "Pergunta C1")]);

const today = (items: ReviewItem[]): TodayResponse => ({
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  session: {
    version: 1, date: "2026-12-11", source: "agent", rationale: "Revisão.", notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null }, items,
  },
});

function assessment(body: { courseId: string; lessonId: string; cardId: string }, status: "pendente" | "corrigida", score: number | null): Assessment {
  const { courseId, lessonId, cardId } = body;
  return {
    id: `${courseId}-${lessonId}-${cardId}`, item: { target: "card", courseId, lessonId, cardId }, answer: { text: "" },
    answeredAt: "2026-12-11T10:00:00.000Z", elapsedMs: 1000, status, score, option: null, criteria: [],
    gradedBy: status === "pendente" ? null : { by: "core" }, gradedAt: status === "pendente" ? null : "2026-12-11T10:00:00.000Z",
  };
}

// O TanStack avisa os observadores num setTimeout depois de o pedido já contar como terminado: sob carga, o flush
// saía antes do aviso e o teste lia a tela antiga. Em microtarefa, o aviso chega antes de o pedido sair da contagem.
notifyManager.setScheduler(queueMicrotask);

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let posts: AnswerCardRequest[];
let asked: string[];
let graded: Record<string, Assessment[]>;
let grades: number;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  posts = [];
  asked = [];
  graded = {};
  grades = 0;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const json = (data: unknown) => Promise.resolve(new Response(JSON.stringify(data), { status: 200 }));
    if (url === "/api/reviews/grade") {
      grades++;
      return json({ remaining: 0 });
    }
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as AnswerCardRequest;
      posts.push(body);
      const isChoice = body.option !== undefined;
      const result = assessment(body, isChoice ? "corrigida" : "pendente", isChoice ? (body.option === 1 ? 100 : 0) : null);
      return json({
        assessment: isChoice ? { ...result, option: { chosen: body.option!, expected: 1, correct: body.option === 1 } } : result,
        rubric: { ...(isChoice ? { expectedOption: 1 } : {}), criteria: ["Critério esperado"], explanation: "Porque sim." },
      });
    }
    const lessonId = new URL(url, "http://x").searchParams.get("lessonId")!;
    asked.push(lessonId);
    return json({ assessments: graded[lessonId] ?? [] });
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.unstubAllGlobals();
});

const tick = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
/** Espera os pedidos terminarem, e não um tempo fixo: com a máquina carregada, 10 ms não bastam. */
async function flush() {
  await tick();
  for (let n = 0; n < 50 && client.isFetching() + client.isMutating() > 0; n++) await tick();
}
async function open(items: ReviewItem[], lesson?: ReviewItem, cards?: { lessonRef: ReviewItem["lessonRef"]; cardId: string }[]) {
  client.setQueryData(queryKeys.today, today(items));
  await act(async () => root.render(
    <QueryClientProvider client={client}><ReviewScreen {...lesson?.lessonRef} cards={cards} /></QueryClientProvider>,
  ));
  await flush();
}
const button = (name: RegExp) => [...host.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))!;
async function click(target: HTMLElement) {
  await act(async () => target.click());
  await flush();
}
const prompt = () => host.querySelector("h2")?.textContent;
const text = () => host.textContent ?? "";
async function choose(option: 1 | 2) {
  await click(host.querySelectorAll<HTMLElement>("[role=radio]")[option - 1]!);
  await click(button(/^Tenho certeza/));
}
const write = (value: string) => act(async () => {
  const field = host.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});
const next = () => click(button(/^(Próximo cartão|Ver resumo)/));

it("intercala as aulas, esconde o nome até responder e mostra De: depois", async () => {
  await open([filas, cache]);
  expect(host.querySelector("h1")?.textContent).toBe("Revisão");
  expect(document.title).toBe("Revisão · Tino");
  expect(prompt()).toBe("Pergunta F1");
  expect(host.innerHTML).not.toMatch(/Filas|Cache/);
  expect(text()).toContain("Cartão 1 de 3");

  await choose(1);
  expect(text()).toContain("De: Filas");
  await next();
  expect(prompt()).toBe("Pergunta C1");
  expect(host.innerHTML).not.toMatch(/Filas|Cache/);
  expect(document.activeElement).toBe(host.querySelector("h2"));
  await choose(1);
  expect(text()).toContain("De: Cache");
  await next();
  expect(prompt()).toBe("Pergunta F2");
  await choose(1);
  expect(button(/^Ver resumo/)).toBeDefined();
  await next();
  expect(text()).toContain("Revisão concluída");
  expect(text()).toContain("3/3");
  expect(posts.map((p) => `${p.lessonId}#${p.cardId}`)).toEqual(["02-filas#c1", "03-cache#c1", "02-filas#c2"]);
});

it("fixa a ordem na entrada, mesmo que o Hoje volte diferente", async () => {
  await open([filas, cache]);
  await act(async () => { client.setQueryData(queryKeys.today, today([cache, { ...filas, cards: [...filas.cards].reverse() }])); });
  await flush();
  expect(prompt()).toBe("Pergunta F1");
  await choose(1);
  await next();
  expect(prompt()).toBe("Pergunta C1");
});

it("se a aula some do Hoje no meio da revisão, o texto ainda não enviado continua na tela", async () => {
  const essay = item("sd", "04-texto", "Texto", [written("c1", "Explique a fila")]);
  await open([essay], essay);
  await write("rascunho que não pode sumir");
  await act(async () => { client.setQueryData(queryKeys.today, today([])); });
  await flush();
  expect(host.querySelector("textarea")?.value).toBe("rascunho que não pode sumir");
});

it("o texto do cartão volta depois de sair e some quando a resposta é aceita", async () => {
  const essay = item("sd", "04-texto", "Texto", [written("c1", "Explique a fila")]);
  const reopen = async () => {
    await act(async () => root.unmount());
    root = createRoot(host);
    await open([essay], essay);
  };
  await open([essay], essay);
  await write("meio caminho");
  await reopen();
  expect(host.querySelector("textarea")?.value).toBe("meio caminho");
  await click(button(/^Tenho certeza/));
  await reopen();
  expect(host.querySelector("textarea")?.value).toBe("");
});

it("repete o errado uma vez no fim, sem chamar a API nem mudar o progresso", async () => {
  await open([filas, cache]);
  await choose(2);
  await next();
  await choose(1);
  await next();
  await choose(1);
  expect(button(/^Ver resumo/)).toBeUndefined();
  await next();

  expect(text()).toContain("De novo, sem valer nota");
  expect(prompt()).toBe("Pergunta F1");
  expect(host.innerHTML).not.toMatch(/Filas|Cache|Porque sim/);
  expect(document.activeElement).toBe(host.querySelector("h2"));
  const bar = host.querySelector("[role=progressbar]")!;
  expect(bar.getAttribute("aria-valuenow")).toBe("3");
  expect(button(/^Sair/)).toBeDefined();

  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  await flush();
  expect(text()).toContain("Certa resposta");
  expect(text()).toContain("Porque sim.");
  expect(text()).toContain("De: Filas");
  expect(document.activeElement).toBe(button(/^Ver resumo/));
  await next();

  expect(text()).toContain("Revisão concluída");
  expect(text()).toContain("2/3");
  expect(posts).toHaveLength(3);
});

it("texto com correção pendente não repete; na misturada mostra De: antes de seguir", async () => {
  await open([item("sd", "02-filas", "Filas", [written("t1", "Explique filas")]), cache]);
  await write("Guarda mensagens");
  await click(button(/^Tenho certeza/));
  expect(prompt()).toBe("Explique filas");
  expect(text()).toContain("De: Filas");
  expect(button(/^Tenho certeza/)).toBeUndefined();
  expect(host.querySelector("textarea")?.readOnly).toBe(true);
  expect(document.activeElement).toBe(button(/^Próximo cartão/));
  await next();
  await choose(1);
  await next();
  expect(text()).toContain("Revisão concluída");
  expect(text()).not.toContain("De novo");
});

it("na revisão por aula o texto espera a pessoa ler os critérios, e o erro corrigido pelo servidor volta no fim", async () => {
  const lesson = item("sd", "02-filas", "Filas", [written("t1", "Explique filas"), choice("c1", "Pergunta F1")]);
  await open([lesson, cache], lesson);
  expect(host.querySelector("h1")?.textContent).toBe("Revisão: Filas");
  graded["02-filas"] = [assessment({ ...lesson.lessonRef, cardId: "t1" }, "corrigida", 0)];
  await click(button(/^Tenho certeza/));
  expect(prompt()).toBe("Explique filas");
  expect(text()).toContain("Critério esperado");
  await next();
  expect(prompt()).toBe("Pergunta F1");
  await choose(1);
  await next();
  expect(text()).toContain("De novo, sem valer nota");
  expect(prompt()).toBe("Explique filas");
  await click(button(/^Mostrar resposta/));
  expect(text()).toContain("Critério esperado");
  expect(text()).not.toContain("De:");
  await next();
  expect(text()).toContain("Revisão concluída");
  expect(posts).toHaveLength(2);
});

it("usa a ordem do servidor, na fila e na repetição, e não mostra o cartão antes dela", async () => {
  const fetchNow = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") return fetchNow(url, init);
    await held;
    return Response.json({ assessments: [], optionOrders: { c1: [2, 1] } });
  });
  const labels = () => [...host.querySelectorAll("[role=radio], main li")].map((node) => node.textContent).join(" | ");
  await open([cache]);
  expect(prompt()).toBeUndefined();
  expect(text()).toContain("Abrindo a revisão");
  release();
  await flush();
  expect(labels()).toMatch(/^Errada.*\| Certa/);
  await choose(1);
  expect(posts[0]?.option).toBe(2);
  await next();
  expect(text()).toContain("De novo, sem valer nota");
  expect(labels()).toMatch(/^Errada.*\| Certa/);
});

it("se a consulta da ordem falha, o cartão abre na ordem original", async () => {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("{}", { status: 500 })));
  await open([cache]);
  expect(prompt()).toBe("Pergunta C1");
  expect(host.querySelector("[role=radio]")?.textContent).toContain("Certa resposta");
});

it("acompanha as correções de todas as aulas da sessão", async () => {
  await open([filas, cache]);
  expect(new Set(asked)).toEqual(new Set(["02-filas", "03-cache"]));
});

it("sem cartões pendentes, diz que não há o que rever", async () => {
  await open([{ ...cache, status: "done", cards: [{ ...cache.cards[0]!, status: "answered" }] }]);
  expect(text()).toContain("Nenhum cartão para rever agora.");
  expect(host.querySelector('a[href="#/hoje"]')).not.toBeNull();
  expect(text()).not.toContain("Revisão concluída");
});

it("sem revisão na sessão, diz o mesmo", async () => {
  await open([]);
  expect(text()).toContain("Nenhum cartão para rever agora.");
});

it("com a lista de cartões, abre só esses e termina; respondidos, não puxa outros", async () => {
  const only = [{ lessonRef: filas.lessonRef, cardId: "c2" }, { lessonRef: cache.lessonRef, cardId: "c1" }];
  await open([filas, cache], undefined, only);
  expect(prompt()).toBe("Pergunta F2");
  expect(text()).toContain("Cartão 1 de 2");
  await choose(1);
  await next();
  expect(prompt()).toBe("Pergunta C1");
  await choose(1);
  await next();
  expect(text()).toContain("Revisão concluída");
  expect(text()).toContain("2/2");
  expect(posts.map((p) => `${p.lessonId}#${p.cardId}`)).toEqual(["02-filas#c2", "03-cache#c1"]);

  const answered = (entry: ReviewItem, id: string): ReviewItem => ({ ...entry, cards: entry.cards.map((card) => (card.id === id ? { ...card, status: "answered" } : card)) });
  act(() => root.unmount());
  root = createRoot(host);
  await open([answered(filas, "c2"), answered(cache, "c1")], undefined, only);
  expect(prompt()).toBeUndefined();
  expect(text()).not.toContain("Pergunta F1");
});

const answerWritten = async (value: string) => {
  await write(value);
  await click(button(/^Tenho certeza/));
};
const leave = async () => {
  act(() => root.unmount());
  root = createRoot(host);
  await flush();
};
const essays = item("sd", "04-texto", "Texto", [written("t1", "Explique A"), written("t2", "Explique B")]);

it("a revisão curta pede a correção uma vez ao acabar, mesmo com cartões sobrando no dia", async () => {
  await open([essays], undefined, [{ lessonRef: essays.lessonRef, cardId: "t1" }]);
  expect(grades).toBe(0);
  await answerWritten("fila");
  expect(grades).toBe(0);
  await next();
  expect(grades).toBe(1);
  await leave();
  expect(grades).toBe(1);
});

it("o resumo diz que a correção pedida no fim está em andamento; se ela falhar, oferece de novo", async () => {
  const fetchNow = globalThis.fetch;
  let fail = () => {};
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    url === "/api/reviews/grade" ? new Promise((_, reject) => { grades++; fail = () => reject(new TypeError("sem rede")); }) : fetchNow(url, init));
  await open([essays], undefined, [{ lessonRef: essays.lessonRef, cardId: "t1" }]);
  await answerWritten("fila");
  await act(async () => button(/Ver resumo/).click());
  await tick();
  expect(text()).toContain("Corrigindo. Você pode sair desta tela.");
  expect(button(/^Corrigir agora/).getAttribute("aria-disabled")).toBe("true");
  await act(async () => button(/^Corrigir agora/).click());
  expect(grades).toBe(1);
  fail();
  await flush();
  expect(text()).toContain("ainda está sem nota");
  expect(button(/^Corrigir agora/).getAttribute("aria-disabled")).not.toBe("true");
});

it("quem sai no meio manda para a correção o que já respondeu", async () => {
  await open([essays]);
  await answerWritten("fila");
  await leave();
  expect(grades).toBe(1);
});

it("quem sai com o envio a caminho também tem a resposta corrigida, depois de gravada", async () => {
  const fetchNow = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/reviews/answer") await held;
    return fetchNow(url, init);
  });
  await open([essays]);
  await write("fila");
  await act(async () => button(/^Tenho certeza/).click());
  act(() => root.unmount());
  root = createRoot(host);
  expect(grades).toBe(0);
  release();
  await flush();
  expect(grades).toBe(1);
});

it("abrir e sair sem resposta de texto não pede correção", async () => {
  await open([essays, cache]);
  await leave();
  await open([cache]);
  await choose(1);
  await next();
  await leave();
  expect(grades).toBe(0);
});

const done = (entry: ReviewItem, id: string): ReviewItem => ({ ...entry, cards: entry.cards.map((card) => (card.id === id ? { ...card, status: "answered" } : card)) });
const rubric = { expectedOption: 1, criteria: ["Critério esperado"], explanation: "Porque sim." };
/** O servidor depois do F5: a consulta traz a avaliação e a régua do que já foi respondido. */
function reloaded(answer: () => { assessments: Assessment[]; rubrics?: Record<string, typeof rubric>; changes?: LearningChanges }) {
  const fetchNow = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (init?.method === "POST") return fetchNow(url, init);
    const lesson = new URL(url, "http://x").searchParams.get("lessonId");
    return Promise.resolve(Response.json(lesson === "02-filas" ? answer() : { assessments: [] }));
  });
}
const wrong = assessment({ ...filas.lessonRef, cardId: "c1" }, "corrigida", 0);

it("depois de recarregar, o errado de antes volta na repetição, sem nota nova e uma vez só", async () => {
  localStorage.clear();
  reloaded(() => ({ assessments: [wrong], rubrics: { c1: rubric } }));
  await open([done(filas, "c1"), cache]);
  expect(prompt()).toBe("Pergunta F2");
  expect(text()).toContain("Cartão 2 de 3");
  await choose(1);
  await next();
  await choose(1);
  await next();
  expect(text()).toContain("De novo, sem valer nota");
  expect(prompt()).toBe("Pergunta F1");
  await click(button(/^Mostrar resposta/));
  await next();
  expect(text()).toContain("Revisão concluída");
  expect(posts).toHaveLength(2);

  act(() => root.unmount());
  root = createRoot(host);
  await open([done(done(filas, "c1"), "c2"), done(cache, "c1")]);
  expect(text()).toContain("Nenhum cartão para rever agora.");
});

it("o resumo diz, antes do placar, o que virou e o que ainda falha depois das respostas", async () => {
  localStorage.clear();
  const proof = (cardId: string, asked: string) => ({ lessonRef: filas.lessonRef, cardId, prompt: asked });
  reloaded(() => ({ assessments: [], ...(posts.length === 2 && { changes: { firmed: proof("c1", "Pergunta F1"), failing: proof("c2", "Pergunta F2") } }) }));
  await open([filas], filas);
  await choose(1);
  await next();
  await choose(2);
  await next();
  await click(button(/^Mostrar resposta/));
  await next();
  expect(text()).toContain("Você errava isto e hoje acertou: Pergunta F1");
  expect(text()).toContain("O que ainda falha: Pergunta F2");
  const title = text().indexOf("Revisão concluída");
  expect(text().indexOf("ainda falha")).toBeGreaterThan(title);
  expect(text().indexOf("ainda falha")).toBeLessThan(text().indexOf("min", title));
});
