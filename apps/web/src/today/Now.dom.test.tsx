// @vitest-environment happy-dom
// A tela Agora: um passo, o motivo, um botão. Cobre cada `kind`, o Enter, o preparo da aula e a escolha do rumo.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { NextStepItem, OverviewResponse, TodayResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { cancelPreparation, dismissPreparation } from "./preparation.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const ref = (lessonId: string, courseId = "sd") => ({ courseId, lessonId });
const course = (id: string, title: string, done: number, total: number, archived = false): OverviewResponse["courses"][number] => ({
  id,
  title,
  goal: "",
  lessons: [{ id: "02-filas", title: "Filas", summary: "", minutes: 20 }] as OverviewResponse["courses"][number]["lessons"],
  planned: [],
  total,
  done,
  completed: [],
  next: null,
  archived,
  lastActivityAt: null,
});
const overview: OverviewResponse = {
  profileExists: true,
  courses: [course("sd", "Sistemas distribuídos", 2, 9), course("ingles", "Inglês técnico", 0, 4), course("velho", "Redes", 1, 3, true)],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};
const counts = { done: 2, total: 9 };
const lesson = { lessonRef: ref("03-consenso"), title: "Consenso", courseTitle: "Sistemas distribuídos" };
const steps = {
  review: { kind: "review", lessons: [{ lessonRef: ref("02-filas"), cards: 6 }], minutes: 6, reason: { code: "cards_due", due: 6, early: 0, requiredByNext: 6 } },
  continueReview: { kind: "continue_review", lessons: [{ lessonRef: ref("02-filas"), cards: 4 }, { lessonRef: ref("01-b"), cards: 1 }], minutes: 5, reason: { code: "review_started", answered: 2, total: 7 } },
  continueLesson: { kind: "continue_lesson", ...lesson, minutes: 20, reason: { code: "lesson_started", ...counts } },
  start: { kind: "start_lesson", ...lesson, minutes: 20, reason: { code: "next_lesson", ...counts } },
  prepare: { kind: "prepare_lesson", ...lesson, minutes: 20, reason: { code: "lesson_not_written", ...counts } },
  noFocus: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } },
  finished: { kind: "choose_direction", minutes: null, reason: { code: "course_finished", done: 9, total: 9 } },
} satisfies Record<string, NextStepItem>;

function todayWith(now: NextStepItem, then: NextStepItem | null = null): TodayResponse {
  return {
    session: null,
    needsInterview: false,
    andamento: { plan: null, course: { id: "sd", title: "Sistemas distribuídos", ...counts }, last14: [true], sessions14: 1, streakNote: "3 dias seguidos", trail: null },
    nextStep: { now, then },
  };
}

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let visit = 0;
/** O que o servidor responde; `calls` guarda o que foi pedido. */
let today: TodayResponse;
let calls: { method: string; path: string; body: unknown; signal: AbortSignal | null | undefined }[];
let answer: (path: string) => Promise<Response> | Response;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  location.hash = "#/hoje";
  calls = [];
  answer = () => new Response(null, { status: 204 });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    if (path === "/api/today") return Response.json(today);
    if (path === "/api/overview") return Response.json(overview);
    calls.push({ method: init?.method ?? "GET", path, body: init?.body ? JSON.parse(String(init.body)) : null, signal: init?.signal });
    return answer(path);
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    cancelPreparation();
    dismissPreparation();
  });
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function open(now: NextStepItem, then: NextStepItem | null = null, language: "pt" | "en" = "pt") {
  today = todayWith(now, then);
  await show(language);
}

async function show(language: "pt" | "en" = "pt") {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.today, today);
  client.setQueryData(queryKeys.overview, overview);
  await act(async () => root.render(<LanguageContext value={language}><QueryClientProvider key={++visit} client={client}><TodayScreen /></QueryClientProvider></LanguageContext>));
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
const buttons = () => [...host.querySelectorAll("button")];
const button = (name: string) => buttons().find((item) => item.textContent?.startsWith(name));
const primary = () => [...host.querySelectorAll<HTMLButtonElement>("button[class*='primary']")];
const title = () => host.querySelector("h2")?.textContent;
const enter = (target: EventTarget = document.body, init: KeyboardEventInit = {}) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init })));

describe("respostas sem nota", () => {
  it("sem nada à espera não mostra aviso", async () => {
    await open(steps.start);
    expect(button("Corrigir agora")).toBeUndefined();
  });

  it("só corrige quando a pessoa pede, e diz quando não deu", async () => {
    today = { ...todayWith(steps.start), ungraded: 2 };
    await show();
    expect(host.textContent).toContain("2 respostas de texto ainda estão sem nota.");
    expect(calls).toEqual([]);
    answer = () => Response.json({ remaining: 2 });
    await act(async () => button("Corrigir agora")!.click());
    await settle();
    expect(calls.map(({ method, path }) => [method, path])).toEqual([["POST", "/api/reviews/grade"]]);
    expect(host.textContent).toContain("2 respostas continuam sem nota");
    expect(button("Tentar corrigir de novo")).toBeDefined();
  });
});

describe("foco ao corrigir", () => {
  it("quando o aviso some com o foco no botão, o foco vai para o título da tela", async () => {
    today = { ...todayWith(steps.start), ungraded: 1 };
    await show();
    button("Corrigir agora")!.focus();
    await act(async () => client.setQueryData(queryKeys.today, todayWith(steps.start)));
    await settle();
    expect(button("Corrigir agora")).toBeUndefined();
    expect(document.activeElement?.tagName).toBe("H1");
  });
});

describe("o passo de agora", () => {
  it.each([
    ["review", steps.review, "Revisar 6 cartões de Filas", "6 cartões vencem hoje; a próxima aula depende deles.", "Cerca de 6 min.", "Começar a revisão", "#/revisao/sd/02-filas"],
    ["continue_review", steps.continueReview, "Revisar mais 5 cartões de 2 aulas", "Você já respondeu 2 de 7 cartões desta revisão.", "Cerca de 5 min.", "Continuar a revisão", "#/revisao"],
    ["continue_lesson", steps.continueLesson, "Continuar a aula 03: Consenso", "Você já fez o exercício desta aula e ainda não a concluiu.", "Cerca de 20 min.", "Continuar a aula", "#/aula/sd/03-consenso?from=today"],
    ["start_lesson", steps.start, "Começar a aula 03: Consenso", "É a próxima aula do estudo em foco; você concluiu 2 de 9.", "Cerca de 20 min.", "Começar a aula", "#/aula/sd/03-consenso?from=today"],
  ] as const)("%s: diz o que fazer, quanto leva e por quê, e um só botão (clique ou Enter) leva lá", async (_kind, step, name, reason, minutes, action, href) => {
    await open(step);
    expect(host.querySelector("h1")?.textContent).toBe("Agora");
    expect(title()).toBe(name);
    expect(host.textContent).toContain(reason);
    expect(host.textContent).toContain(minutes);
    expect(primary()).toHaveLength(1);
    expect(primary()[0]?.textContent).toContain(action);
    await act(async () => primary()[0]!.click());
    expect(location.hash).toBe(href);
    location.hash = "#/hoje";
    await enter();
    expect(location.hash).toBe(href);
  });

  it("o motivo separa o que venceu, o que entrou antes e o que a próxima aula exige", async () => {
    await open({ ...steps.review, reason: { code: "cards_due", due: 1, early: 2, requiredByNext: 1 } });
    expect(host.textContent).toContain("1 cartão vence hoje e 2 entram adiantados; a próxima aula depende de 1 deles.");
    await open({ ...steps.review, reason: { code: "cards_due", due: 3, early: 0, requiredByNext: 0 } });
    expect(host.textContent).toContain("3 cartões vencem hoje.");
    expect(host.textContent).not.toContain("depende");
  });

  it("Enter com foco em outro controle é dele, e tecla segurada não conta", async () => {
    await open(steps.start);
    const link = host.querySelector<HTMLElement>("dl a")!;
    link.focus();
    await enter(link);
    expect(location.hash).toBe("#/hoje");
    await enter(document.body, { repeat: true });
    expect(location.hash).toBe("#/hoje");
  });

  it("mostra o que vem depois e o foco atual, sem um segundo botão principal", async () => {
    await open(steps.review, steps.start);
    const facts = [...host.querySelectorAll("dl > *")].map((item) => item.textContent);
    expect(facts).toEqual(["Depois disso", "Começar a aula 03: Consenso · 20 min", "Foco", "Sistemas distribuídos · 2 de 9 aulas"]);
    expect(host.querySelector("dl a")?.getAttribute("href")).toBe("#/estudo/sd");
    expect(primary()).toHaveLength(1);
  });

  it("não traz os últimos 14 dias nem a sequência", async () => {
    await open(steps.start);
    expect(host.textContent).not.toMatch(/14 dias|seguidos/);
  });

  it("em inglês", async () => {
    await open(steps.review, steps.prepare, "en");
    expect(host.querySelector("h1")?.textContent).toBe("Now");
    expect(title()).toBe("Review 6 cards from Filas");
    expect(host.textContent).toContain("6 cards are due today; the next lesson depends on them.");
    expect(host.textContent).toContain("Prepare lesson 03: Consenso");
    expect(primary()[0]?.textContent).toContain("Start the review");
  });
});

describe("a sessão de hoje", () => {
  const session: NonNullable<TodayResponse["session"]> = {
    version: 1,
    date: "2026-12-11",
    source: "agent",
    rationale: "Primeiro a aula, depois o lembrete.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      { id: "a", kind: "lesson", title: "Consenso", minutes: 20, status: "pending", lessonRef: ref("03-consenso") },
      { id: "b", kind: "recall", title: "Lembrar", minutes: 5, status: "pending", lessonRef: ref("02-filas"), question: "O que é fila?", answer: "Uma ordem." },
    ],
  };

  it("fica recolhida, com quantos itens e minutos faltam; j abre e leva o foco à linha", async () => {
    today = { ...todayWith(steps.start), session };
    await show();
    const details = host.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")?.textContent).toContain("2 itens · 25 min");
    expect(details.textContent).toContain("Primeiro a aula, depois o lembrete.");
    await act(async () => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true })));
    expect(details.open).toBe(true);
    expect((document.activeElement as HTMLElement).dataset.sessionRow).toBe("a");
    await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true })));
    expect((document.activeElement as HTMLElement).dataset.sessionRow).toBe("b");
  });

  it("o lembrete continua respondível ali", async () => {
    today = { ...todayWith(steps.start), session };
    await show();
    await act(async () => host.querySelector<HTMLElement>("[data-session-row='b']")!.click());
    await act(async () => button("Mostrar resposta")!.click());
    await act(async () => button("Próximo")!.click());
    expect(calls).toMatchObject([{ method: "POST", path: "/api/today/items/b/status", body: { status: "done" } }]);
  });
});

describe("preparar a aula", () => {
  const path = "/api/courses/sd/lessons/03-consenso/prepare";
  const refuse = (status: number, message: string) => Response.json({ error: { code: status === 409 ? "conflict" : "upstream_failed", message } }, { status });

  it("prepara, avisa que demora e que pode sair, e no fim oferece começar sem navegar sozinho", async () => {
    const written = Promise.withResolvers<Response>();
    answer = () => written.promise;
    await open(steps.prepare);
    expect(title()).toBe("Preparar a aula 03: Consenso");
    expect(host.textContent).toContain("A aula está no plano, mas ainda não foi escrita.");
    await enter();
    await enter(); // repetir não manda outro pedido nem cancela
    expect(calls).toMatchObject([{ method: "POST", path, body: {} }]);
    expect(host.querySelector("[role='status']")?.textContent).toContain("Escrevendo a aula");
    expect(host.textContent).toContain("alguns minutos");
    expect(host.textContent).toContain("Você pode sair desta tela");
    expect(host.textContent).not.toMatch(/%/);
    expect(primary()).toHaveLength(0);
    expect(document.activeElement).toBe(host.querySelector("h2"));

    today = todayWith(steps.start);
    written.resolve(new Response(null, { status: 204 }));
    await settle();
    expect(location.hash).toBe("#/hoje");
    expect(host.querySelector("[role='status']")?.textContent).toContain("A aula está pronta.");
    expect(primary()[0]?.textContent).toContain("Começar a aula");
    await act(async () => primary()[0]!.click());
    expect(location.hash).toBe("#/aula/sd/03-consenso?from=today");
  });

  it("sair da tela não cancela: ao voltar, a escrita continua à vista", async () => {
    answer = () => new Promise<Response>(() => {});
    await open(steps.prepare);
    await enter();
    await act(async () => root.render(<p>outra tela</p>));
    expect(calls[0]?.signal?.aborted).toBe(false);
    await open(steps.prepare);
    expect(host.textContent).toContain("Escrevendo a aula");
    expect(button("Cancelar")).toBeDefined();
  });

  it.each([
    ["falha", 502, "Não deu para escrever a aula. Nada foi gravado."],
    ["409", 409, "Esta aula já está sendo escrita."],
  ])("%s: explica com a frase do servidor e deixa tentar de novo", async (_name, status, message) => {
    answer = () => refuse(status, message);
    await open(steps.prepare);
    await enter();
    await settle();
    expect(host.querySelector("[role='alert']")?.textContent).toContain(message);
    answer = () => new Promise<Response>(() => {});
    expect(primary()[0]?.textContent).toContain("Tentar de novo");
    await act(async () => primary()[0]!.click());
    expect(calls).toHaveLength(2);
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(host.textContent).toContain("Escrevendo a aula");
  });

  it("sem resposta do servidor, não afirma que nada foi gravado", async () => {
    answer = () => Promise.reject(new TypeError("fetch failed"));
    await open(steps.prepare);
    await enter();
    await settle();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("A conexão com o Tino caiu");
    expect(host.textContent).not.toContain("fetch failed");
  });

  it("cancelar interrompe o pedido e volta a oferecer o preparo", async () => {
    answer = () =>
      new Promise((_resolve, reject) => {
        calls.at(-1)!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    await open(steps.prepare);
    await enter();
    await act(async () => button("Cancelar")!.click());
    await settle();
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(primary()[0]?.textContent).toContain("Preparar a aula");
  });

  it("se outro passo vira o de agora, a escrita aparece ao lado e ainda dá para cancelar", async () => {
    answer = () => new Promise<Response>(() => {});
    await open(steps.prepare);
    await enter();
    await open(steps.review, steps.prepare);
    expect(title()).toContain("Revisar 6 cartões");
    expect(host.textContent).toContain("Escrevendo a aula 03: Consenso");
    expect(button("Cancelar")).toBeDefined();
    expect(primary()).toHaveLength(1);
  });
});

describe("escolher o rumo", () => {
  async function type(value: string) {
    const input = host.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  const submit = () => act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));

  it("sem foco: lista os estudos ativos e escolher um grava o foco", async () => {
    await open(steps.noFocus);
    expect(title()).toBe("Escolha o que estudar");
    expect(host.textContent).not.toContain("Redes");
    expect(host.querySelector("dl")).toBeNull();
    today = todayWith(steps.start);
    await act(async () => button("Inglês técnico")!.click());
    await settle();
    expect(calls).toMatchObject([{ method: "PUT", path: "/api/focus", body: { courseId: "ingles" } }]);
    expect(title()).toBe("Começar a aula 03: Consenso");
    expect(document.activeElement).toBe(host.querySelector("h2"));
  });

  it("foco recusado: mostra a frase do servidor e mantém a lista", async () => {
    answer = () => Response.json({ error: { code: "conflict", message: "Este estudo está arquivado." } }, { status: 409 });
    await open(steps.noFocus);
    await act(async () => button("Inglês técnico")!.click());
    await settle();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Este estudo está arquivado.");
    expect(button("Inglês técnico")).toBeDefined();
  });

  it("\"Quero aprender\" leva o pedido escrito para a conversa, sem enviar", async () => {
    await open(steps.noFocus);
    await type("  filas & mensageria ");
    await submit();
    expect(new URLSearchParams(location.hash.split("?")[1]).get("draft")).toBe("Quero aprender filas & mensageria");
    expect(calls).toEqual([]);
  });

  it("vazio, o botão e o Enter levam ao campo", async () => {
    await open(steps.noFocus);
    await enter();
    expect(document.activeElement).toBe(host.querySelector("input"));
    expect(location.hash).toBe("#/hoje");
  });

  it("curso terminado: reconhece o término e não oferece o mesmo estudo", async () => {
    await open(steps.finished);
    expect(title()).toBe("Você terminou Sistemas distribuídos");
    expect(host.textContent).toContain("As 9 aulas estão concluídas.");
    expect(button("Sistemas distribuídos")).toBeUndefined();
    expect(button("Inglês técnico")).toBeDefined();
  });

  it("antes da primeira conversa, diz o que contar e só mostra o campo", async () => {
    today = { ...todayWith(steps.noFocus), needsInterview: true, andamento: { ...todayWith(steps.noFocus).andamento, course: null } };
    const courses = overview.courses;
    overview.courses = [];
    try {
      await show();
      expect(title()).toBe("O que você quer aprender?");
      expect(host.textContent).toContain("quanto tempo por dia");
      expect(host.querySelectorAll("ul button")).toHaveLength(0);
      expect(primary()).toHaveLength(1);
    } finally {
      overview.courses = courses;
    }
  });
});
