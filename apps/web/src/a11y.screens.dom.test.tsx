// @vitest-environment happy-dom
// Card 257: checagem automática de acessibilidade (axe-core) nas telas Hoje, Conversa, Estudo e Quadro.
// Renderiza o app inteiro (lateral, link de pular e tela) em cada rota, com dados fictícios no cache.
// Falha com violação séria ou crítica, ou com regra pulada por erro; as menores ficam listadas na saída do teste.
import type { Board, EnginesResponse, OverviewResponse, TodayResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeSerious, installFakeCanvas } from "./a11y-check.ts";
import { directionsWith, view } from "./direction/direction.test-data.ts";
import { queryKeys } from "./api/query-keys.ts";
import { App } from "./app/App.tsx";
import { resetModelChoice } from "./tutor/modelChoice.ts";

// A Conversa e o Estudo mostram o seletor de provedor quando a flag está ligada; o teste cobre o caso ligado.
const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("./flags.ts", () => ({ flags: flagState }));

const ref = { courseId: "sd", lessonId: "02-filas" };
const course: OverviewResponse["courses"][number] = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "Entender filas e entrega pelo menos uma vez.",
  lessons: [
    { id: "01-intro", title: "Introdução", summary: "Por que distribuir", minutes: 10, hasCheck: true, written: true },
    { id: "02-filas", title: "Filas e idempotência", summary: "Reprocessar sem cobrar duas vezes", minutes: 15, hasCheck: true, written: true },
  ],
  planned: [],
  total: 2,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas e idempotência" },
  archived: false,
  lastActivityAt: "2026-12-08T10:00:00.000Z",
};
const overview: OverviewResponse = {
  profileExists: true,
  courses: [course],
  todayRemaining: 1,
  boardPending: 2,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};
const today: TodayResponse = {
  session: {
    version: 1,
    date: "2026-12-11",
    source: "agent",
    rationale: "Primeiro a revisão, depois a aula nova.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      { id: "r", kind: "recall", title: "Lembrar", minutes: 5, status: "done", lessonRef: ref, question: "O que é idempotência?", answer: "Repetir sem mudar o resultado." },
      { id: "l", kind: "lesson", title: "Filas e idempotência", subtitle: "Aula 02", minutes: 15, status: "pending", lessonRef: ref },
    ],
  },
  needsInterview: false,
  andamento: {
    plan: { week: 3, total: 8 },
    course: { id: "sd", title: "Sistemas distribuídos", done: 1, total: 2 },
    last14: [true, true, false, true, false, false, false, true, true, true, false, true, true, false],
    sessions14: 8,
    streakNote: null,
    trail: null,
  },
  nextStep: {
    now: { kind: "start_lesson", lessonRef: ref, title: "Filas e idempotência", courseTitle: "Sistemas distribuídos", minutes: 15, reason: { code: "next_lesson", done: 1, total: 3 } },
    then: null,
  },
};
const lessonCard = { id: "a", kind: "lesson" as const, title: "Filas e idempotência", minutes: 15, lessonRef: ref, scheduledFor: null, completedAt: null, result: null, saved: null };
const savedCard = {
  ...lessonCard,
  id: "saved:2026-11-30-hexagonal",
  kind: "saved" as const,
  title: "Arquitetura hexagonal",
  minutes: null,
  lessonRef: null,
  saved: { id: "2026-11-30-hexagonal", kind: "link" as const, url: "https://example.com/hexagonal", savedAt: "2026-11-30T10:00:00.000Z" },
};
const board: Board = {
  pending: 2,
  inbox: [savedCard],
  lanes: [
    {
      courseId: "sd",
      title: "Sistemas distribuídos",
      done: 1,
      total: 2,
      idleDays: 1,
      accuracy: null,
      columns: { saved: [], todo: [lessonCard], week: [], done: [{ ...lessonCard, id: "b", title: "Introdução", completedAt: "2026-12-10T10:00:00.000Z" }] },
    },
  ],
};
const conversation = {
  entries: [
    { at: "2026-12-11T10:00:00.000Z", role: "user" as const, text: "Quero estudar filas" },
    { at: "2026-12-11T10:00:01.000Z", role: "assistant" as const, text: "Vamos começar pela entrega pelo menos uma vez." },
  ],
};
const all = ["default", "low", "medium", "high"] as const;
const engines: EnginesResponse["engines"] = [
  { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  { id: "codex", name: "Codex", status: "installed", loginStatus: "logged_in", models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
];

/** O app abre um EventSource para os avisos do servidor; aqui ele nunca conecta nem recebe nada. */
class SilentEventSource {
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  close() {}
}

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // Nada sai para a rede: o que as telas pedem já está no cache; o resto (ex.: /api/today/ensure) falha calado.
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  vi.stubGlobal("EventSource", SilentEventSource);
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  installFakeCanvas();
  // Data fixa: a lateral mostra há quanto tempo cada estudo foi aberto ("há 3 d").
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T12:00:00.000Z") });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetModelChoice();
  location.hash = "";
});

function renderApp(hash: string, cold = false) {
  location.hash = hash;
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  if (!cold) {
    client.setQueryData(queryKeys.overview, overview);
    client.setQueryData(queryKeys.today, today);
    client.setQueryData(queryKeys.conversation, conversation);
  }
  client.setQueryData(queryKeys.board, board);
  client.setQueryData(queryKeys.directions, directionsWith({ latest: view() }));
  client.setQueryData(queryKeys.routine, { routine: { version: 1, days: [{ weekday: 1, cue: "Depois do jantar", time: "20:00", minutes: 30 }], slack: 0, closedWeek: null }, revision: "r1", issue: null });
  client.setQueryData([...queryKeys.conversation, "sd"], conversation);
  client.setQueryData(queryKeys.engines, { engines });
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  act(() => root.render(<QueryClientProvider client={client}>{<App />}</QueryClientProvider>));
}

describe("acessibilidade automática das telas principais (card 257)", () => {
  it.each([
    ["Agora", "#/hoje", "Filas e idempotência"],
    ["Conversar", "#/orientador", "Vamos começar pela entrega pelo menos uma vez."],
    ["Estudo", "#/estudo/sd?lesson=02-filas", "Sistemas distribuídos"],
    ["Rumo", "#/rumo", "Arquitetura hexagonal"],
  ])("%s", async (scene, hash, expected) => {
    renderApp(hash);
    // Confere que a tela certa abriu com os dados fictícios, e não um "carregando" ou um erro.
    expect(document.querySelector("main")?.textContent).toContain(expected);
    expect(await axeSerious(scene)).toEqual([]);
  });
});

describe("abertura com o servidor lento", () => {
  it.each([
    ["#/hoje", "Abrindo o dia…", "Filas e idempotência"],
    ["#/trilha/sd", "Abrindo o estudo…", "Montar o mapa"],
    ["#/orientador", "Abrindo a conversa…", "O estudo em foco é “Sistemas distribuídos”"],
  ])("%s mantém o aviso até chegar o conteúdo", async (hash, message, expected) => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const slow = Promise.withResolvers<void>();
    vi.stubGlobal("fetch", async (path: string) => {
      // Histórico vazio chega antes do perfil que define a saudação.
      if (path === "/api/conversation") return Response.json({ entries: [] });
      await slow.promise;
      if (path === "/api/overview") return Response.json(overview);
      if (path === "/api/today") return Response.json(today);
      if (path === "/api/courses/sd/trail") return Response.json({ courseId: "sd", title: course.title, mapped: "none", units: [], next: null });
      return new Response(null, { status: 500 });
    });
    renderApp(hash, true);
    const main = host.querySelector("main")!;
    const heading = main.querySelector("h1");
    const notices = () => Array.from(main.querySelectorAll('[role="status"]'), (node) => node.textContent);
    expect(notices()).toContain(message);
    if (hash === "#/orientador") {
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(main.querySelector("textarea")).not.toBeNull();
      expect(notices()).toContain(message);
    }
    await act(async () => {
      slow.resolve();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(main.textContent).toContain(expected);
    expect(notices()).not.toContain(message);
    expect(main.querySelector("h1")).toBe(heading);
  });
});
