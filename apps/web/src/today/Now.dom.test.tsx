// @vitest-environment happy-dom
// A tela Agora: um passo, o motivo, um botão. Cobre cada `kind`, o Enter, o preparo da aula e a escolha do rumo.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DirectionsResponse, LessonStep, NextStepItem, OverviewResponse, PreparationResponse, ShortStep, TodayResponse, WeekClosing } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { resetDirectionRun, startChoice } from "../direction/direction-run.ts";
import { directionsWith, trialClosing, view } from "../direction/direction.test-data.ts";
import { markRevisited } from "../lesson/revisit.ts";
import { askedIn } from "@tino/core/lesson/step-answers.schema.ts";
import { saveProgress } from "../lesson/step-progress.ts";
import { resetPreparation } from "./preparation.ts";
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
  review: { kind: "review", lessons: [{ lessonRef: ref("02-filas"), cards: 6 }], minutes: 6, reason: { code: "cards_due", due: 6, early: 0, requiredByNext: 6, sureWrong: 0, fragilePart: null } },
  continueReview: { kind: "continue_review", lessons: [{ lessonRef: ref("02-filas"), cards: 4 }, { lessonRef: ref("01-b"), cards: 1 }], minutes: 5, reason: { code: "review_started", answered: 2, total: 7 } },
  continueLesson: { kind: "continue_lesson", ...lesson, minutes: 20, reason: { code: "lesson_started", ...counts } },
  start: { kind: "start_lesson", ...lesson, minutes: 20, reason: { code: "next_lesson", ...counts } },
  revisit: {
    kind: "revisit_lesson", lessonRef: ref("02-filas"), title: "Filas", courseTitle: "Sistemas distribuídos", minutes: null,
    reason: { code: "weak_base", wrongAt: "2026-12-11T10:00:00.000Z", mistake: "Confundir fila com pilha" },
    others: [],
    before: { kind: "start_lesson", ...lesson, minutes: 20, reason: { code: "next_lesson", ...counts } },
  },
  prepare: { kind: "prepare_lesson", ...lesson, minutes: 20, reason: { code: "lesson_not_written", ...counts } },
  noFocus: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } },
  finished: { kind: "choose_direction", minutes: null, reason: { code: "course_finished", done: 9, total: 9 } },
} satisfies Record<string, NextStepItem>;

function todayWith(now: NextStepItem, then: NextStepItem | null = null): TodayResponse {
  return {
    session: null,
    needsInterview: false,
    andamento: { plan: null, course: now === steps.noFocus ? null : { id: "sd", title: "Sistemas distribuídos", ...counts }, last14: [true], sessions14: 1, streakNote: "3 dias seguidos", trail: null },
    nextStep: { now, then },
  };
}

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let visit = 0;
/** O que o servidor responde; `calls` guarda o que foi pedido. */
let today: TodayResponse;
/** O que o servidor diz do Rumo; `null` quando o teste não trata dele. */
let directions: DirectionsResponse | null;
/** A escrita que segue no servidor; `undefined` quando ele não responde. */
let preparation: PreparationResponse["preparation"] | undefined;
let calls: { method: string; path: string; body: unknown; signal: AbortSignal | null | undefined }[];
let answer: (path: string) => Promise<Response> | Response;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  location.hash = "#/hoje";
  localStorage.clear();
  calls = [];
  preparation = null;
  directions = null;
  answer = () => new Response(null, { status: 204 });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    if (path === "/api/today") return Response.json(today);
    if (path === "/api/overview") return Response.json(overview);
    if (path === "/api/directions" && directions) return Response.json(directions);
    // A linha do Rumo tem teste próprio; aqui ela não tem o que dizer.
    if (path === "/api/directions" || path === "/api/routine") return new Response(null, { status: 404 });
    if (path === "/api/preparation") {
      if (preparation === undefined) throw new TypeError("fetch failed");
      return Response.json({ preparation });
    }
    // A leitura da aula, para dizer em que parte ela está, não é pedido da pessoa.
    if (!init?.method && /^\/api\/courses\/[^/]+\/lessons\/[^/]+$/.test(path)) return answer(path);
    calls.push({ method: init?.method ?? "GET", path, body: init?.body ? JSON.parse(String(init.body)) : null, signal: init?.signal });
    return answer(path);
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(async () => {
  act(() => resetPreparation());
  act(() => resetDirectionRun());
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
    ["review", steps.review, "Revisar 6 cartões de Filas", "6 cartões para revisar; a próxima aula depende deles.", "Cerca de 6 min.", "Começar a revisão", "#/revisao/sd/02-filas"],
    ["continue_review", steps.continueReview, "Revisar mais 5 cartões de 2 aulas", "Você já respondeu 2 de 7 cartões desta revisão.", "Cerca de 5 min.", "Continuar a revisão", "#/revisao"],
    ["continue_lesson", steps.continueLesson, "Continuar a aula 03: Consenso", "Você já fez o exercício desta aula e ainda não a concluiu.", "Cerca de 20 min.", "Continuar a aula", "#/aula/sd/03-consenso?from=today"],
    ["start_lesson", steps.start, "Começar a aula 03: Consenso", "É a próxima aula deste estudo; você concluiu 2 de 9.", "Cerca de 20 min.", "Começar a aula", "#/aula/sd/03-consenso?from=today"],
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

  it("aula de outro estudo: diz qual terminou e qual continua", async () => {
    const other = { ...steps.start, lessonRef: { courseId: "ia", lessonId: "02-limites" }, title: "Limites", courseTitle: "Avaliar agentes" };
    await open(other);
    expect(host.textContent).toContain("Você terminou Sistemas distribuídos. Continue o que você já começou: Avaliar agentes.");
    await open(steps.start);
    expect(host.textContent).not.toContain("Você terminou");
  });

  it("o motivo separa o que venceu, o que entrou antes e o que a próxima aula exige", async () => {
    await open({ ...steps.review, reason: { code: "cards_due", due: 1, early: 2, requiredByNext: 1, sureWrong: 0, fragilePart: null } });
    expect(host.textContent).toContain("1 cartão para revisar e 2 entram adiantados; a próxima aula depende de 1 deles.");
    await open({ ...steps.review, reason: { code: "cards_due", due: 3, early: 0, requiredByNext: 0, sureWrong: 0, fragilePart: null } });
    expect(host.textContent).toContain("3 cartões para revisar.");
    expect(host.textContent).not.toContain("depende");
  });

  it.each([
    ["pt", "1 cartão entra adiantado; a parte “O aviso” ficou para rever."],
    ["en", "1 card comes in early; the part “O aviso” is marked to revisit."],
  ] as const)("cartão que só entrou por causa de uma parte para rever diz isso (%s)", async (language, expected) => {
    await open({ ...steps.review, reason: { ...steps.review.reason, due: 0, early: 1, requiredByNext: 0, fragilePart: "O aviso" } }, null, language);
    expect(host.textContent).toContain(expected);
  });

  it.each([
    ["pt", 1, "; inclui 1 resposta em que você tinha certeza e errou."],
    ["pt", 2, "; inclui 2 respostas em que você tinha certeza e errou."],
    ["en", 1, "; includes 1 answer you were sure about and got wrong."],
  ] as const)("o motivo da revisão conta o erro com certeza (%s, %i)", async (language, sureWrong, expected) => {
    await open({ ...steps.review, reason: { ...steps.review.reason, sureWrong } }, null, language);
    expect(host.textContent).toContain(expected);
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
    expect(host.textContent).toContain("6 cards to review; the next lesson depends on them.");
    expect(host.textContent).toContain("Prepare lesson 03: Consenso");
    expect(primary()[0]?.textContent).toContain("Start the review");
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
    preparation = undefined;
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
    expect(calls.map((call) => call.path)).toEqual([path, `${path}/stop`]);
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(primary()[0]?.textContent).toContain("Preparar a aula");
  });

  const onServer = (over: Partial<NonNullable<PreparationResponse["preparation"]>> = {}) => ({ ...lesson, state: "writing" as const, researching: false, error: null, ...over });

  it("diz que está pesquisando quando a escrita pedida aqui usa a web, e volta a só escrever se ela falha", async () => {
    vi.useFakeTimers();
    try {
      await open(steps.prepare);
      await act(() => vi.advanceTimersByTimeAsync(10));
      answer = () => new Promise(() => {});
      await act(async () => primary()[0]!.click());
      expect(host.textContent).toContain("Escrevendo a aula.");
      preparation = onServer({ researching: true });
      await act(() => vi.advanceTimersByTimeAsync(2_100));
      expect(host.querySelector("[role='status']")?.textContent).toBe("Pesquisando fontes e escrevendo a aula. Leva alguns minutos.");
      preparation = onServer();
      await act(() => vi.advanceTimersByTimeAsync(2_100));
      expect(host.querySelector("[role='status']")?.textContent).toBe("Escrevendo a aula. Leva alguns minutos.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("depois de recarregar, mostra a escrita que segue no servidor e a aula pronta, sem novo pedido", async () => {
    vi.useFakeTimers();
    try {
      preparation = onServer();
      await open(steps.prepare);
      await act(() => vi.advanceTimersByTimeAsync(10));
      expect(host.textContent).toContain("Escrevendo a aula");
      expect(button("Cancelar")).toBeDefined();
      preparation = null;
      await act(() => vi.advanceTimersByTimeAsync(2_100));
      expect(host.textContent).not.toContain("Escrevendo a aula");
      expect(calls).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("depois de recarregar, cancelar avisa o servidor; se o aviso não chega, a escrita volta a aparecer", async () => {
    preparation = onServer();
    await open(steps.prepare);
    await settle();
    answer = () => Promise.reject(new TypeError("fetch failed"));
    await act(async () => button("Cancelar")!.click());
    await settle();
    expect(calls.map((call) => call.path)).toEqual([`${path}/stop`]);
    expect(button("Cancelar")).toBeDefined();
    answer = () => {
      preparation = null;
      return new Response(null, { status: 204 });
    };
    await act(async () => button("Cancelar")!.click());
    await settle();
    expect(button("Cancelar")).toBeUndefined();
    expect(primary()[0]?.textContent).toContain("Preparar a aula");
  });

  it("depois de recarregar, a falha que o servidor guardou aparece com o motivo", async () => {
    preparation = onServer({ state: "failed", error: "Não deu para escrever a aula." });
    await open(steps.prepare);
    await settle();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Não deu para escrever a aula.");
    expect(primary()[0]?.textContent).toContain("Tentar de novo");
  });

  it("a conexão caiu, mas o servidor segue escrevendo: não diz que falhou", async () => {
    answer = () => {
      preparation = onServer();
      return Promise.reject(new TypeError("fetch failed"));
    };
    await open(steps.prepare);
    await enter();
    await settle();
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(host.textContent).toContain("Escrevendo a aula");
  });

  it("dispensar a falha de uma aula que não é o passo de agora avisa o servidor", async () => {
    preparation = onServer({ state: "failed", error: "Não deu." });
    await open(steps.review, steps.prepare);
    await settle();
    answer = () => {
      preparation = null;
      return new Response(null, { status: 204 });
    };
    await act(async () => button("Dispensar")!.click());
    await settle();
    expect(calls.map((call) => call.path)).toEqual([`${path}/dismiss`]);
    expect(button("Dispensar")).toBeUndefined();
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
    expect(new URLSearchParams(location.hash.split("?")[1]).get("draft")).toBe("Quero aprender: filas & mensageria");
    expect(calls).toEqual([]);
  });

  it("\"Não sei o que estudar\" leva a Rumo, sem tomar o lugar do botão de destaque", async () => {
    await open(steps.noFocus);
    const link = [...document.links].find((item) => item.textContent === "Não sei o que estudar");
    expect(link?.getAttribute("href")).toBe("#/rumo");
    expect(document.querySelectorAll("main [class*='primary'], [class*='now'] [class*='primary']")).toHaveLength(1);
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

  it.each([
    ["pt", 2, "Prova completa em 2 de 9 aulas. Para completar, acerte de novo nas revisões dos próximos dias."],
    ["pt", 9, "Prova completa em todas as aulas."],
    ["en", 2, "Proof complete in 2 of 9 lessons. To complete it, get them right again in the reviews over the next days."],
  ] as const)("curso terminado: diz o que já está provado e o que falta (%s, %i)", async (language, proven, expected) => {
    const lessons = Array.from({ length: 9 }, (_, n) => ({
      lessonId: `0${n + 1}-a`, title: `Aula ${n + 1}`, written: true, requires: [], dependents: 0,
      state: n < proven ? "proven" : "incomplete",
      proof: { days: { have: 2, need: 2, missing: 0 }, spaced: { have: n < proven ? 1 : 0, need: 1, missing: n < proven ? 0 : 1, minDays: 7 } },
      cards: { total: 1, due: 0, waiting: 0, nextReviewAt: null }, answers: [],
    }));
    answer = (path) => path === "/api/courses/sd/evidence" ? Response.json({ courseId: "sd", nextLesson: null, weakBase: null, otherBases: [], lessons }) : new Response(null, { status: 404 });
    await open(steps.finished, null, language);
    await settle();
    expect(host.textContent).toContain(expected);
  });

  it("com a direção escolhida, não pede outra escolha até o estudo e a aula 1 chegarem", async () => {
    let created!: () => void;
    answer = () => new Promise((resolve) => { created = () => resolve(Response.json({})); });
    directions = directionsWith({ latest: view() });
    await open(steps.noFocus);
    await act(async () => void startChoice({ name: view().name, directionId: "avaliar", title: "Avaliar agentes" }, client));
    // O servidor já encadeou a aula, e a consulta dela pode chegar primeiro.
    await act(async () => client.setQueryData(queryKeys.preparation, { preparation: { ...steps.prepare, state: "writing", startedAt: new Date().toISOString(), error: null } }));
    expect(host.textContent).toContain("Criando o estudo e o plano de “Avaliar agentes”.");
    expect(title()).toBeUndefined();
    expect(primary()).toHaveLength(0);
    expect(host.textContent).not.toContain("Escrevendo");
    today = todayWith(steps.prepare);
    await act(async () => created());
    await settle();
    expect(title()).toContain("aula 03: Consenso");
  });

  it("depois de recarregar, a escolha que o servidor termina dá lugar ao passo, sem pedir outra", async () => {
    const latest = view();
    directions = directionsWith({ latest, run: { kind: "choose", name: latest.name, directionId: "avaliar", title: "Avaliar agentes", state: "running", error: null } });
    await open(steps.noFocus);
    await settle();
    expect(title()).toBeUndefined();
    directions = directionsWith({ latest });
    today = todayWith(steps.start);
    await act(async () => void client.invalidateQueries({ queryKey: queryKeys.directions }));
    await settle();
    expect(title()).toBe("Começar a aula 03: Consenso");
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

describe("reler a base antes da aula nova", () => {
  const prepareLater: NextStepItem = { ...steps.revisit, lessonRef: ref("04-a"), before: steps.prepare };

  it("diz qual aula, por quê e qual foi o erro, e leva até ela", async () => {
    await open(steps.revisit, steps.start);
    expect(title()).toBe("Reler a aula 02: Filas");
    expect(host.textContent).toContain("A próxima aula depende desta, e você errou aqui: “Confundir fila com pilha”.");
    expect(host.textContent).toContain("Começar a aula 03: Consenso");
    expect(primary()).toHaveLength(1);
    await enter();
    expect(location.hash).toBe("#/aula/sd/02-filas?from=today");
  });

  it("sem nome para o erro, diz só que errou", async () => {
    await open({ ...steps.revisit, lessonRef: ref("05-b"), reason: { ...steps.revisit.reason, mistake: null } });
    expect(host.textContent).toContain("A próxima aula depende desta, e você errou aqui na última vez.");
  });

  it("dá para seguir para a aula nova, e o pedido não volta até um erro novo", async () => {
    const revisit = { ...steps.revisit, lessonRef: ref("06-c") };
    await open(revisit, steps.start);
    await act(async () => button("Seguir para a aula 03")!.click());
    expect(location.hash).toBe("#/aula/sd/03-consenso?from=today");
    await open(revisit, steps.start);
    expect(title()).toBe("Começar a aula 03: Consenso");
    expect(host.textContent).not.toContain("Depois disso");
    await open({ ...revisit, reason: { ...revisit.reason, wrongAt: "2999-01-01T00:00:00.000Z" } }, steps.start);
    expect(title()).toBe("Reler a aula 06: Filas");
  });

  it("com duas bases, resolver a primeira leva à segunda, e só depois à aula nova", async () => {
    const [first, second] = [ref("09-f"), ref("10-g")];
    const revisit = { ...steps.revisit, lessonRef: first, others: [{ lessonRef: second, title: "Pilhas", courseTitle: steps.revisit.courseTitle, reason: { ...steps.revisit.reason, mistake: null } }] };
    markRevisited(first, steps.revisit.reason.wrongAt);
    await open(revisit);
    expect(title()).toBe("Reler a aula 10: Pilhas");
    expect(host.textContent).not.toContain("Confundir fila com pilha");
    markRevisited(second, steps.revisit.reason.wrongAt);
    await open(revisit);
    expect(title()).toBe("Começar a aula 03: Consenso");
  });

  it("com a aula nova por escrever, a saída mostra o preparo na mesma tela e leva o foco", async () => {
    await open(prepareLater, steps.prepare);
    button("Seguir para a aula 03")!.focus();
    await act(async () => button("Seguir para a aula 03")!.click());
    expect(title()).toBe("Preparar a aula 03: Consenso");
    expect(document.activeElement).toBe(host.querySelector("h2"));
    expect(location.hash).toBe("#/hoje");
  });

  it("com cartões para adiantar, 10 minutos trazem os cartões; sem eles, o botão nem aparece", async () => {
    const revisit = { ...steps.revisit, lessonRef: ref("08-e") };
    await open(revisit, steps.start);
    expect(button("Só tenho 10 minutos")).toBeUndefined();
    today = {
      ...todayWith(revisit, steps.start),
      session: {
        version: 1, date: "2026-12-11", source: "agent", rationale: "x", notice: null, generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
        items: [{ id: "r", kind: "review", title: "Revisão: Filas", minutes: 2, status: "pending", lessonRef: ref("02-filas"), cards: [{ id: "c1", kind: "texto", prompt: "q", status: "pending" }] }],
      },
    };
    answer = () => Response.json({ ...today, shortStep: { kind: "review", minutes: 2, cards: [{ lessonRef: ref("02-filas"), cardId: "c1" }], remaining: 0 } });
    await show();
    await act(async () => button("Só tenho 10 minutos")!.click());
    await settle();
    expect(title()).toBe("Revisar 1 cartão de Filas");
    expect(button("Seguir para")).toBeUndefined();
  });

  it("depois da revisão, a releitura já feita não aparece no que vem depois", async () => {
    const revisit = { ...steps.revisit, lessonRef: ref("07-d") };
    markRevisited(revisit.lessonRef);
    await open(steps.review, revisit);
    expect(host.querySelector("dd")?.textContent).toContain("Começar a aula 03: Consenso");
  });
});

describe("aula em partes", () => {
  const question = (name: string) => ({ question: name, options: [1, 2, 3].map((n) => ({ text: `${n}`, correct: n === 1, ...(n === 1 ? {} : { repair: "x" }) })), why: "x" });
  const parts = ["um", "dois"].map((id) => ({ id, title: id, text: id, check: question(id), secondCase: question(`${id} 2`) })) as unknown as LessonStep[];
  const done = (count: number) =>
    saveProgress(ref("03-consenso"), Object.fromEntries(parts.slice(0, count).map((step) => [step.id, { check: 1, done: true as const, asked: askedIn(step) }])));
  const lessonData = {
    courseId: "sd", courseTitle: "Sistemas distribuídos", fileName: "a.md", filePath: "a.md", completedAt: null, exerciseResult: null,
    lesson: { id: "03-consenso", title: "Consenso", summary: "x", objective: "x", minutes: 20, explanation: "x", example: "x", steps: parts, exercise: { kind: "explicar", prompt: "x" } },
  };
  const answerWith = (step?: ShortStep) => (path: string) => Response.json(path.includes("/lessons/") ? lessonData : { ...today, shortStep: step });

  it("começada, diz em que parte a pessoa parou e não promete o tempo da aula inteira", async () => {
    done(1);
    answer = answerWith();
    await open(steps.start);
    await settle();
    expect(title()).toBe("Continuar a aula 03, parte 2 de 2: Consenso");
    expect(primary()[0]?.textContent).toContain("Continuar a aula");
    expect(host.textContent).not.toContain("Cerca de");
  });

  it("com as partes feitas, diz que falta o exercício", async () => {
    done(2);
    answer = answerWith();
    await open(steps.start);
    await settle();
    expect(title()).toBe("Continuar a aula 03: Consenso");
    expect(host.textContent).toContain("Você já fez todas as partes; falta o exercício.");
  });

  it("respondida noutro navegador, continua de onde o cofre diz", async () => {
    answer = (path) => Response.json(path.includes("/lessons/") ? { ...lessonData, stepAnswers: { um: { check: 1 } } } : { ...today });
    await open(steps.start);
    await settle();
    expect(title()).toBe("Continuar a aula 03, parte 2 de 2: Consenso");
  });

  it.each([[0, "Faça só a parte 1 de 2; o resto"], [1, "Faça só a parte 2 de 2; o resto"], [2, "faça só o exercício"]])("com 10 minutos e %i partes feitas, diz qual fazer", async (count, expected) => {
    done(count);
    answer = answerWith(steps.start);
    await open(steps.start);
    await settle();
    await act(async () => button("Só tenho 10 minutos")!.click());
    await settle();
    await settle();
    expect(host.textContent).toContain(expected);
  });
});

const shortReview: ShortStep = { kind: "review", minutes: 4, cards: [{ lessonRef: ref("02-filas"), cardId: "c1" }, { lessonRef: ref("02-filas"), cardId: "c2" }], remaining: 9 };
const shortHref = "#/revisao?cartao=sd%2F02-filas%2Fc1&cartao=sd%2F02-filas%2Fc2";
const short = (step: ShortStep) => () => Response.json({ ...today, shortStep: step });
const longReview = { ...steps.review, minutes: 25 };

describe("só tenho 10 minutos", () => {
  const ask = "Só tenho 10 minutos";

  it("troca o passo pela parte da revisão que cabe, abre só esses cartões e dá para voltar", async () => {
    answer = short(shortReview);
    await open(longReview, steps.start);
    expect(calls).toEqual([]);
    await act(async () => button(ask)!.click());
    await settle();
    expect(calls).toMatchObject([{ method: "GET", path: "/api/today?minutes=10" }]);
    expect(title()).toBe("Revisar 2 cartões de Filas");
    expect(host.textContent).toContain("Cerca de 4 min. Os outros 9 cartões ficam para depois.");
    expect(document.activeElement).toBe(host.querySelector("h2"));
    expect(primary()).toHaveLength(1);
    await enter();
    expect(location.hash).toBe(shortHref);

    location.hash = "#/hoje";
    await act(async () => button("Ver o passo completo")!.click());
    expect(title()).toBe("Revisar 6 cartões de Filas");
    expect(document.activeElement).toBe(host.querySelector("h2"));
    expect(button(ask)).toBeDefined();
  });

  it("sem cartões, a própria aula, dita como parte", async () => {
    answer = short(steps.start);
    await open(steps.start);
    await act(async () => button(ask)!.click());
    await settle();
    expect(title()).toBe("Começar a aula 03: Consenso");
    expect(host.textContent).toContain("Não há cartões para revisar. Faça só uma parte da aula; o resto fica para outro dia.");
  });

  it("se a consulta falha, avisa e mantém o passo", async () => {
    answer = () => new Response(null, { status: 500 });
    await open(longReview);
    await act(async () => button(ask)!.click());
    await settle();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Não deu para buscar um passo curto.");
    expect(title()).toBe("Revisar 6 cartões de Filas");
  });

  it("não aparece quando o passo já cabe, no preparo e na escolha do rumo", async () => {
    for (const step of [steps.review, steps.prepare, steps.noFocus]) {
      await open(step);
      expect(button(ask)).toBeUndefined();
    }
  });
});

describe("dia livre", () => {
  const free = { source: "routine" as const, free: true, minutes: null, cue: null, time: null, next: null };
  const openFree = async (now: NextStepItem, step?: ShortStep) => {
    today = { ...todayWith(now, steps.start), studyDay: free };
    answer = step ? short(step) : () => new Response(null, { status: 500 });
    await show();
    await settle();
  };

  it("diz que é dia livre e oferece a revisão curta, com botão neutro e sem atalho", async () => {
    await openFree(longReview, shortReview);
    expect(title()).toBe("Hoje é seu dia livre");
    expect(host.textContent).toContain("Se quiser, há uma revisão curta: Revisar 2 cartões de Filas · 4 min");
    expect(host.textContent).not.toContain("Depois disso");
    expect(primary()).toHaveLength(0);
    expect(button("Só tenho 10 minutos")).toBeUndefined();
    await enter();
    expect(location.hash).toBe("#/hoje");
    await act(async () => button("Começar a revisão")!.click());
    expect(location.hash).toBe(shortHref);
  });

  it("sem revisão, deixa adiantar a aula; sem o passo curto, vale o passo inteiro", async () => {
    await openFree(steps.start, steps.start);
    expect(host.textContent).toContain("Se quiser adiantar: Começar a aula 03: Consenso · 20 min");
    await openFree(longReview);
    expect(host.textContent).toContain("Revisar 6 cartões de Filas · 25 min");
  });

  it("com outra aula sendo escrita, diz que esta espera, e o botão não pede nada", async () => {
    preparation = { lessonRef: { courseId: "redes", lessonId: "02-tcp" }, title: "TCP", courseTitle: "Redes", state: "writing", researching: false, error: null };
    await openFree(steps.prepare, steps.prepare);
    expect(host.textContent).toContain("Espere a outra aula ficar pronta");
    expect(button("Preparar a aula")?.getAttribute("aria-disabled")).toBe("true");
    await act(async () => button("Preparar a aula")!.click());
    expect(calls.filter(({ method }) => method === "POST")).toEqual([]);
  });

  it("ao escolher o rumo, só acrescenta a frase", async () => {
    await openFree(steps.noFocus);
    expect(title()).toBe("Escolha o que estudar");
    expect(host.textContent).toContain("Hoje é seu dia livre");
    expect(primary()).toHaveLength(0);
  });

  it("sem rotina, nada muda", async () => {
    today = { ...todayWith(steps.start), studyDay: { ...free, source: "plan", free: false, minutes: 20 } };
    await show();
    expect(title()).toBe("Começar a aula 03: Consenso");
    expect(host.textContent).not.toContain("dia livre");
    expect(primary()).toHaveLength(1);
  });
});

describe("fechamento do teste da direção", () => {
  const close: NextStepItem = { kind: "close_trial", minutes: null, trial: trialClosing(), reason: { code: "trial_ended" } };

  it("é o passo de agora, com os fatos, a pergunta e três saídas; a aula fica para depois", async () => {
    await open(close, steps.continueLesson);
    expect(title()).toBe("Fechar o teste: Avaliar o trabalho de agentes");
    expect(host.textContent).toContain("O prazo terminou em 20 de dez. de 2026. Você estudou em 3 dias e concluiu 2 de 5 aulas.");
    expect(host.textContent).toContain("Gosto de revisar o trabalho dos outros?");
    expect(host.querySelector("dl")?.textContent).toContain("Continuar a aula 03: Consenso");
    expect(primary()).toHaveLength(0);
    await enter();
    expect(calls).toEqual([]);
  });

  it("continuar grava, e a aula vira o passo, com o foco no título", async () => {
    await open(close, steps.continueLesson);
    answer = () => {
      today = todayWith(steps.continueLesson);
      return new Response(null, { status: 204 });
    };
    button("Continuar")!.focus();
    await act(async () => button("Continuar")!.click());
    await settle();
    expect(calls.map(({ path, body }) => [path, body])).toEqual([["/api/directions/2026-12-10-avaliar/close-trial", { revision: "r1", outcome: "continue" }]]);
    expect(title()).toBe("Continuar a aula 03: Consenso");
    expect(document.activeElement).toBe(host.querySelector("h2"));
    expect(location.hash).toBe("#/hoje");
  });

  it.each(["Ajustar", "Trocar de direção"])("%s segue em Rumo", async (name) => {
    await open(close);
    await act(async () => button(name)!.click());
    await settle();
    expect(location.hash).toBe("#/rumo");
  });

  it("sem estudo, não cobra", async () => {
    await open({ ...close, trial: trialClosing({ studied: 0, lessons: 0 }) });
    expect(host.textContent).toContain("Não houve estudo neste teste. Dá para decidir daqui.");
    // Cartões de outro estudo podem estar vencidos: a tela não sabe se algo se acumulou.
    expect(host.textContent).not.toContain("acumul");
  });

  it("aparece também em dia livre, sem mostrar o que vem depois", async () => {
    today = { ...todayWith(close, steps.start), studyDay: { free: true } as TodayResponse["studyDay"] };
    await show("en");
    expect(title()).toBe("Wrap up the trial: Avaliar o trabalho de agentes");
    expect(host.textContent).not.toContain("After that");
  });

  it("depois de uma revisão começada, aparece no que vem depois", async () => {
    await open(steps.continueReview, close);
    expect(host.querySelector("dl")?.textContent).toContain("Fechar o teste: Avaliar o trabalho de agentes");
  });
});

describe("fechamento da semana", () => {
  const closing: WeekClosing = { week: "2026-12-14", revision: "rev", weekdays: [1, 3, 6], studied: 2, agreed: { total: 3, studied: 2 }, lessons: 1, fulfilled: true, drop: null };
  const openWeek = async (part: Partial<WeekClosing> = {}, language: "pt" | "en" = "pt") => {
    today = { ...todayWith(steps.start), weekClosing: { ...closing, ...part } };
    await show(language);
  };
  const block = () => host.querySelector("section[aria-labelledby]");
  const saved = () => { today = todayWith(steps.start); return Response.json({ routine: { version: 1, days: [], slack: 0, closedWeek: null }, revision: "b", issue: null }); };

  it.each([
    ["dias e aulas", {}, "Você estudou em 2 dos 3 dias combinados e concluiu 1 aula. Semana cumprida."],
    ["sem folga que cubra", { studied: 1, agreed: { total: 3, studied: 1 }, lessons: 0, fulfilled: false }, "Você estudou em 1 dos 3 dias combinados."],
    ["um só dia combinado", { studied: 1, agreed: { total: 1, studied: 1 }, lessons: 2 }, "Você estudou no dia combinado e concluiu 2 aulas. Semana cumprida."],
    ["dias a mais", { studied: 4, lessons: 0 }, "Você estudou em 2 dos 3 dias combinados. Também estudou em 2 outros dias. Semana cumprida."],
    ["só fora dos combinados", { studied: 1, agreed: { total: 3, studied: 0 }, lessons: 0, fulfilled: false }, "Você estudou em 1 dia."],
    ["rotina sem data", { studied: 3, agreed: null, fulfilled: false }, "Você estudou em 3 dias e concluiu 1 aula."],
    ["sem estudo", { studied: 0, agreed: { total: 3, studied: 0 }, lessons: 0, fulfilled: false }, "Não houve estudo na semana passada. Os dias não se acumulam: esta semana começa do zero."],
  ] as [string, Partial<WeekClosing>, string][])("só fatos: %s", async (_name, part, sentence) => {
    await openWeek(part);
    expect(block()?.querySelector("p")?.textContent).toBe(sentence);
    expect(block()?.textContent).not.toMatch(/atras|%|falt|perd/i);
    expect(primary()).toHaveLength(1);
    expect(title()).toBe("Começar a aula 03: Consenso");
  });

  it("propõe tirar o dia que não aconteceu, e tirar grava e some com o bloco", async () => {
    await openWeek({ drop: 6 });
    expect(block()?.textContent).toContain("O sábado não teve estudo nas duas últimas semanas. Quer tirar esse dia da rotina?");
    answer = saved;
    const remove = button("Tirar o sábado")!;
    remove.focus();
    await act(async () => remove.click());
    await settle();
    expect(calls).toMatchObject([{ method: "POST", path: "/api/routine/close-week", body: { week: "2026-12-14", revision: "rev", change: { action: "remove", weekday: 6 } } }]);
    expect(block()).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("h2"));
  });

  it("manter fecha a semana sem mudar os dias", async () => {
    await openWeek();
    expect(button("Tirar")).toBeUndefined();
    answer = saved;
    await act(async () => button("Manter")!.click());
    await settle();
    expect(calls[0]?.body).toEqual({ week: "2026-12-14", revision: "rev", change: { action: "keep" } });
    expect(block()).toBeNull();
  });

  it("editar marca os dias ali mesmo; cancelar volta ao botão e nenhum dia não é salvo", async () => {
    await openWeek();
    await act(async () => button("Editar")!.click());
    const boxes = [...host.querySelectorAll<HTMLInputElement>("input[type='checkbox']")];
    expect(boxes.map((box) => box.labels?.[0]?.textContent)).toEqual(["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]);
    expect(boxes.map((box) => box.checked)).toEqual([true, false, true, false, false, true, false]);
    expect(document.activeElement).toBe(boxes[0]);
    await act(async () => button("Cancelar")!.click());
    expect(document.activeElement).toBe(button("Editar"));

    await act(async () => button("Editar")!.click());
    const box = (index: number) => host.querySelectorAll<HTMLInputElement>("input[type='checkbox']")[index]!;
    for (const index of [0, 2, 5]) await act(async () => box(index).click());
    await act(async () => button("Salvar")!.click());
    expect(calls).toEqual([]);
    expect(host.textContent).toContain("Escolha ao menos um dia.");
    await act(async () => box(6).click());
    await act(async () => box(1).click());
    answer = saved;
    await act(async () => button("Salvar")!.click());
    await settle();
    expect(calls[0]?.body).toMatchObject({ change: { action: "edit", weekdays: [2, 0] } });
  });

  it("se a rotina muda com os dias abertos, as marcas passam a ser as do arquivo", async () => {
    await openWeek();
    await act(async () => button("Editar")!.click());
    answer = () => {
      today = { ...today, weekClosing: { ...closing, revision: "rev2", weekdays: [1, 2, 3, 6] } };
      return Response.json({ error: { code: "conflict", message: "O arquivo rotina.json mudou." } }, { status: 409 });
    };
    await act(async () => button("Salvar")!.click());
    await settle();
    expect(block()?.querySelector("[role='alert']")?.textContent).toBe("O arquivo rotina.json mudou.");
    await act(async () => button("Salvar")!.click());
    await settle();
    expect(calls.map((call) => call.body)).toMatchObject([
      { revision: "rev", change: { weekdays: [1, 3, 6] } },
      { revision: "rev2", change: { weekdays: [1, 2, 3, 6] } },
    ]);
  });

  it("recusado, mostra a frase do servidor e mantém o bloco", async () => {
    await openWeek();
    answer = () => Response.json({ error: { code: "conflict", message: "O arquivo rotina.json mudou." } }, { status: 409 });
    await act(async () => button("Manter")!.click());
    await settle();
    expect(block()?.querySelector("[role='alert']")?.textContent).toBe("O arquivo rotina.json mudou.");
    expect(button("Manter")).toBeDefined();
  });

  it("em inglês", async () => {
    await openWeek({ drop: 1 }, "en");
    expect(block()?.textContent).toContain("You studied on 2 of the 3 agreed days and finished 1 lesson.");
    expect(button("Remove Monday")).toBeDefined();
  });
});
