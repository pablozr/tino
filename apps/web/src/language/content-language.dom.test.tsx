// @vitest-environment happy-dom
// Card 364: o conteúdo do cofre e da conversa recebe o `lang` do próprio texto, nos dois sentidos, e o axe continua sem erro novo.
import type { Board, ConversationEntry, EnginesResponse, OverviewResponse, SessionItem, TodayResponse, Trail } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeSerious, installFakeCanvas } from "../a11y-check.ts";
import { queryKeys } from "../api/query-keys.ts";
import { App } from "../app/App.tsx";
import { LanguageContext, locales } from "./language.ts";
import { resetModelChoice } from "../tutor/modelChoice.ts";

// O seletor de provedor usa a flag ligada, como no teste de acessibilidade das telas.
const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

const all = ["default", "low", "medium", "high"] as const;
const engines: EnginesResponse["engines"] = [
  { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  { id: "codex", name: "Codex", status: "installed", loginStatus: "logged_in", models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
];

const last14 = [true, true, false, true, false, false, false, true, true, true, false, true, true, false];

type Content = {
  course: OverviewResponse["courses"][number];
  rationale: string;
  reviewTitle: string;
  lesson: SessionItem;
  trail: { courseTitle: string; label: string };
  saved: { title: string; url: string };
  savedAmbiguous: { title: string; url: string };
  user: string;
  assistant: string;
  thinking: string;
  stepLabel: string;
  stepDetail: string;
};

/** Curso e conversa em português, com a interface em inglês. */
const ptContent: Content = {
  course: {
    id: "sd",
    title: "Sistemas distribuídos",
    goal: "Projetar serviços que toleram falhas.",
    lessons: [
      { id: "01-intro", title: "Introdução", summary: "Por que distribuir o trabalho", minutes: 10, hasCheck: true, written: true },
      { id: "02-filas", title: "Filas e idempotência", summary: "Reprocessar sem cobrar duas vezes", minutes: 15, hasCheck: true, written: true },
    ],
    planned: [{ id: "03-consenso", title: "Consenso" }],
    total: 3,
    done: 1,
    completed: ["01-intro"],
    next: { id: "02-filas", title: "Filas e idempotência" },
    archived: false,
    lastActivityAt: "2026-12-08T10:00:00.000Z",
  } satisfies OverviewResponse["courses"][number],
  rationale: "Sessão de teste: próxima aula.",
  reviewTitle: "Review: Replicação com líder",
  lesson: { id: "l", kind: "lesson" as const, title: "Filas e idempotência", subtitle: "Lesson 02 · Reprocessar sem cobrar duas vezes", minutes: 15, status: "pending" as const, lessonRef: { courseId: "sd", lessonId: "02-filas" } },
  trail: { courseTitle: "Sistemas distribuídos", label: "Quórum" },
  saved: { title: "Arquitetura hexagonal", url: "https://example.com/arquitetura" },
  savedAmbiguous: { title: "Quorum", url: "https://example.com/quorum" },
  user: "Quero estudar filas",
  assistant:
    "Modo de teste. Esta resposta mostra os blocos ricos do chat.\n\n" +
    "| Termo | Significado |\n| --- | --- |\n| Função pura | Mesma entrada, mesma saída |\n\n" +
    "> Ideia-chave: separe o que calcula do que age no mundo.",
  thinking: "Vou olhar a aula.",
  stepLabel: "Leu a aula",
  stepDetail: "funções puras",
};

/** Curso e conversa em inglês, com a interface em português. */
const enContent: Content = {
  course: {
    id: "sd",
    title: "Distributed systems",
    goal: "Design services that tolerate failures.",
    lessons: [
      { id: "01-intro", title: "Introduction", summary: "Why distribute the work", minutes: 10, hasCheck: true, written: true },
      { id: "02-filas", title: "Leader replication", summary: "How the leader confirms writes", minutes: 15, hasCheck: true, written: true },
    ],
    planned: [{ id: "03-consenso", title: "Consensus" }],
    total: 3,
    done: 1,
    completed: ["01-intro"],
    next: { id: "02-filas", title: "Leader replication" },
    archived: false,
    lastActivityAt: "2026-12-08T10:00:00.000Z",
  } satisfies OverviewResponse["courses"][number],
  rationale: "Session put together by the app: today's review and the next lesson from Distributed systems.",
  reviewTitle: "Revisão: Leader replication",
  lesson: { id: "l", kind: "lesson" as const, title: "Queues and idempotency", subtitle: "Aula 02 · Reprocess items without charging twice", minutes: 15, status: "pending" as const, lessonRef: { courseId: "sd", lessonId: "02-filas" } },
  trail: { courseTitle: "Distributed systems", label: "Quorum" },
  saved: { title: "Hexagonal architecture", url: "https://example.com/architecture" },
  savedAmbiguous: { title: "Kafka", url: "https://example.com/kafka" },
  user: "I want to study queues",
  assistant:
    "Pure function: same input, same output.\n\n" +
    "| Term | Meaning |\n| --- | --- |\n| Pure function | Same input, same output |\n\n" +
    "> Key idea: separate what computes from what acts on the world.",
  thinking: "Let me check the lesson.",
  stepLabel: "Read the lesson",
  stepDetail: "lesson notes",
};

type Fixtures = { overview: OverviewResponse; today: TodayResponse; board: Board; trail: Trail; entries: ConversationEntry[] };

function fixtures(content: Content): Fixtures {
  const ref = { courseId: "sd", lessonId: "02-filas" };
  const overview: OverviewResponse = {
    profileExists: true,
    courses: [content.course],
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
      rationale: content.rationale,
      notice: null,
      generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
      items: [
        { id: "r", kind: "review", title: content.reviewTitle, minutes: 5, status: "pending", lessonRef: ref, cards: [{ id: "c1", kind: "texto", prompt: "q", status: "pending" }] },
        content.lesson,
      ],
    },
    needsInterview: false,
    andamento: {
      plan: { week: 3, total: 8 },
      course: { id: "sd", title: content.course.title, done: 1, total: 3 },
      last14,
      sessions14: 8,
      streakNote: null,
      trail: { courseId: "sd", ...content.trail },
    },
    nextStep: {
      now: { kind: "start_lesson", lessonRef: ref, title: content.course.lessons[1]!.title, courseTitle: content.course.title, minutes: 15, reason: { code: "next_lesson", done: 1, total: 3 } },
      then: { kind: "prepare_lesson", lessonRef: { courseId: "sd", lessonId: "03-x" }, title: content.course.planned[0]!.title, courseTitle: content.course.title, minutes: null, reason: { code: "lesson_not_written", done: 1, total: 3 } },
    },
  };
  const lessonCard = { id: "a", kind: "lesson" as const, title: content.course.lessons[1]!.title, minutes: 15, lessonRef: ref, scheduledFor: null, completedAt: null, result: null, saved: null };
  const plannedCard = { ...lessonCard, id: "p", kind: "planned" as const, title: content.course.planned[0]!.title, minutes: null, lessonRef: null };
  const savedCard = (id: string, saved: { title: string; url: string }) => ({
    ...lessonCard,
    id: `saved:${id}`,
    kind: "saved" as const,
    title: saved.title,
    minutes: null,
    lessonRef: null,
    saved: { id, kind: "link" as const, url: saved.url, savedAt: "2026-11-30T10:00:00.000Z" },
  });
  const board: Board = {
    pending: 3,
    inbox: [savedCard("arquitetura", content.saved), savedCard("ambiguo", content.savedAmbiguous)],
    lanes: [
      {
        courseId: "sd",
        title: content.course.title,
        done: 1,
        total: 3,
        idleDays: 1,
        accuracy: null,
        columns: { saved: [], todo: [plannedCard], week: [], done: [lessonCard] },
      },
    ],
  };
  const entries: ConversationEntry[] = [
    { at: "2026-12-11T10:00:00.000Z", role: "user", text: content.user },
    {
      at: "2026-12-11T10:00:01.000Z",
      role: "assistant",
      text: content.assistant,
      activity: { ms: 3000, steps: [{ kind: "search", label: content.stepLabel, detail: content.stepDetail, ok: true, ms: 1200 }] },
    },
  ];
  const unit = (written: boolean) => ({ id, title }: { id: string; title: string }) => ({
    lessonId: id,
    title,
    written,
    nodes: [{ id, label: title, state: "liberado" as const, requires: [], lessonOnly: true }],
  });
  const trail: Trail = { courseId: "sd", title: content.course.title, mapped: "full", next: null, units: [...content.course.lessons.map(unit(true)), ...content.course.planned.map(unit(false))] };
  return { overview, today, board, trail, entries };
}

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
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  vi.stubGlobal("EventSource", SilentEventSource);
  document.title = "Tino";
  installFakeCanvas();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T12:00:00.000Z") });
  localStorage.clear();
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
  localStorage.clear();
});


function showApp(hash: string, data: Fixtures, language: "pt" | "en") {
  document.documentElement.lang = locales[language];
  location.hash = hash;
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData(queryKeys.overview, data.overview);
  client.setQueryData(queryKeys.today, data.today);
  client.setQueryData(queryKeys.conversation, { entries: data.entries });
  client.setQueryData([...queryKeys.conversation, "sd"], { entries: data.entries });
  client.setQueryData(queryKeys.board, data.board);
  client.setQueryData([...queryKeys.trail, "sd"], data.trail);
  client.setQueryData(queryKeys.engines, { engines });
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  const ui = (
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    </LanguageContext>
  );
  act(() => root.render(ui));
  return client;
}

const textOf = (element: Element | null | undefined) => element?.textContent ?? "";
const langOf = (element: Element | null | undefined) => element?.getAttribute("lang");

/** Trecho visível/elemento por texto exato dentro de um seletor. */
function byText(selector: string, text: string): Element {
  const found = [...host.querySelectorAll(selector)].find((element) => element.textContent === text);
  expect(found, `elemento ${selector} com texto "${text}"`).toBeDefined();
  return found as Element;
}

function labelledName(element: Element | null): string {
  const ids = element?.getAttribute("aria-labelledby")?.split(/\s+/).filter(Boolean) ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

describe("interface em inglês, conteúdo em português", () => {
  let data: Fixtures;
  beforeEach(() => {
    data = fixtures(ptContent);
  });

  it("Agora: passo, foco, justificativa e itens da sessão", async () => {
    showApp("#/hoje", data, "en");
    // Barra lateral: título do curso e aulas no idioma do conteúdo; o progresso e o menu seguem em inglês.
    const courseLink = host.querySelector('a[href="#/estudo/sd"]');
    const [titleId] = courseLink?.getAttribute("aria-labelledby")?.split(" ") ?? [];
    expect(langOf(document.getElementById(titleId ?? ""))).toBe("pt-BR");
    expect(labelledName(courseLink)).toMatch(/^Sistemas distribuídos, 1 of 3 lessons/);
    const options = [...host.querySelectorAll("button[aria-labelledby]")].find((button) => labelledName(button) === "Options for Sistemas distribuídos");
    expect(options).toBeDefined();
    const optionParts = (options?.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id));
    expect(optionParts.map((part) => [textOf(part), langOf(part)])).toEqual([["Options for", null], ["Sistemas distribuídos", "pt-BR"]]);

    expect(langOf(byText("p", ptContent.rationale))).toBe("pt-BR");
    expect(langOf(byText("[data-session-row='r'] span span", "Replicação com líder"))).toBe("pt-BR");
    expect(byText("[data-session-row='r'] span span", "Review:").hasAttribute("lang")).toBe(false);
    expect(langOf(byText("[data-session-row='l'] span span", "Filas e idempotência"))).toBe("pt-BR");
    const subtitle = host.querySelector("[data-session-row='l'] [class*='subtitle']");
    expect(textOf(subtitle)).toBe("Lesson 02 · Reprocessar sem cobrar duas vezes");
    expect(langOf(byText("[data-session-row='l'] [class*='subtitle'] span", "Reprocessar sem cobrar duas vezes"))).toBe("pt-BR");
    expect(byText("[data-session-row='l'] [class*='subtitle'] span", "Lesson 02 · ").hasAttribute("lang")).toBe(false);

    const step = host.querySelector("main h2");
    expect(langOf(byText("main h2 span", "Filas e idempotência"))).toBe("pt-BR");
    expect(step?.hasAttribute("lang")).toBe(false);
    expect(langOf(byText("main dd span", "Consenso"))).toBe("pt-BR");
    expect(langOf(byText("main dd a[href='#/estudo/sd']", "Sistemas distribuídos"))).toBe("pt-BR");

    expect(await axeSerious("Agora em inglês com conteúdo em português")).toEqual([]);
  });

  it("Conversa: mensagens, tabela, citação e atividade", async () => {
    showApp("#/orientador", data, "en");
    expect(langOf(byText("[class*='user']", ptContent.user))).toBe("pt-BR");
    // O texto da resposta recebe o idioma nos blocos; os rótulos das figuras e tabelas continuam na interface.
    const paragraph = byText("p", ptContent.assistant.split("\n\n")[0]!);
    expect(langOf(paragraph)).toBe("pt-BR");
    expect(langOf(byText("th", "Termo"))).toBe("pt-BR");
    expect(langOf(byText("th", "Significado"))).toBe("pt-BR");
    expect(langOf(byText("td", "Função pura"))).toBe("pt-BR");
    expect(langOf(byText("td", "Mesma entrada, mesma saída"))).toBe("pt-BR");
    expect(langOf(byText("p", "Ideia-chave: separe o que calcula do que age no mundo."))).toBe("pt-BR");
    const tableTitle = [...host.querySelectorAll("div span")].find((span) => span.textContent === "Table");
    expect(tableTitle?.closest("[lang]")?.tagName).toBe("HTML");
    expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Expand")?.closest("[lang]")?.tagName).toBe("HTML");
    expect(langOf(byText("details span span", ptContent.stepLabel))).toBe("pt-BR");
    expect(langOf(byText("details small", ptContent.stepDetail))).toBe("pt-BR");

    expect(await axeSerious("Conversa em inglês com conteúdo em português")).toEqual([]);
  });

  it("Estudo: título da tela, aulas e itens planejados", async () => {
    showApp("#/estudo/sd?lesson=02-filas", data, "en");
    const heading = host.querySelector("h1");
    expect(textOf(heading)).toBe("Sistemas distribuídos");
    expect(langOf(heading)).toBe("pt-BR");
    expect(langOf(byText("ol h2 [class*='title']", "Filas e idempotência"))).toBe("pt-BR");
    expect(langOf(byText("ol h2 [class*='title']", "Consenso"))).toBe("pt-BR");
    expect(host.querySelector("ol h2 [class*='status'][lang]")).toBeNull();
    // O título da aula no chip "Com base em perfil plano hoje ..." também é conteúdo.
    const chipTitle = host.querySelector("[class*='chip'] span[lang]");
    expect(textOf(chipTitle)).toBe("Filas e idempotência");
    expect(langOf(chipTitle)).toBe("pt-BR");
    // A conversa do estudo usa o mesmo leitor de idioma.
    expect(langOf(byText("p", ptContent.assistant.split("\n\n")[0]!))).toBe("pt-BR");

    expect(await axeSerious("Estudo em inglês com conteúdo em português")).toEqual([]);
  });

  it("Guardados: faixa, cartões, guardados e andamento; curto ou ambíguo não recebe marca", async () => {
    showApp("#/quadro", data, "en");
    const section = host.querySelector("section[aria-labelledby]");
    const heading = section ? document.getElementById(section.getAttribute("aria-labelledby") ?? "") : null;
    expect(section?.hasAttribute("aria-label")).toBe(false);
    expect(textOf(heading)).toBe("Sistemas distribuídos");
    expect(langOf(heading)).toBe("pt-BR");
    expect(langOf(byText("a[href='#/aula/sd/02-filas'] span[class*='title']", "Filas e idempotência"))).toBe("pt-BR");
    // A dica do estado é da interface: existe no cartão e fica sem marca de idioma.
    const hint = host.querySelector("a[href='#/aula/sd/02-filas'] span[class*='tag']");
    expect(textOf(hint)).not.toBe("");
    expect(langOf(hint)).toBeNull();
    expect(langOf(byText("span[class*='title']", "Consenso"))).toBe("pt-BR");
    expect(langOf(byText("span[class*='title']", "Arquitetura hexagonal"))).toBe("pt-BR");
    expect(byText("span[class*='title']", "Quorum").hasAttribute("lang")).toBe(false);

    const facts = [...host.querySelectorAll("dl > *")];
    const courseTitle = facts[facts.findIndex((item) => item.tagName === "DT" && item.textContent === "Course") + 1];
    expect(textOf(courseTitle)).toBe("Sistemas distribuídos");
    expect(langOf(courseTitle)).toBe("pt-BR");
    expect(langOf(byText("aside a[href='#/estudo/sd'] span span", "Quórum"))).toBe("pt-BR");
    expect(langOf(byText("aside a[href='#/estudo/sd'] span span", "Sistemas distribuídos"))).toBe("pt-BR");
    expect(textOf(host.querySelector("aside a[href='#/estudo/sd'] > span"))).toContain("Next on the learning path: Quórum · Sistemas distribuídos");

    expect(await axeSerious("Guardados em inglês com conteúdo em português")).toEqual([]);
  });

  it("Configurações: só o link do curso na lateral é conteúdo", async () => {
    showApp("#/configuracoes", data, "en");
    const courseLink = host.querySelector('a[href="#/estudo/sd"]');
    const [titleId] = courseLink?.getAttribute("aria-labelledby")?.split(" ") ?? [];
    expect(langOf(document.getElementById(titleId ?? ""))).toBe("pt-BR");
    expect(textOf(host.querySelector("h1"))).toBe("Settings");
    expect(langOf(byText("label", "Português"))).toBe("pt-BR");
    expect(langOf(byText("label", "English"))).toBe("en-US");

    expect(await axeSerious("Configurações em inglês com conteúdo em português")).toEqual([]);
  });

  it("trocar para português sem recarregar mantém o idioma do conteúdo e troca só a interface", async () => {
    showApp("#/hoje", data, "en");
    expect(langOf(document.getElementById(courseIdFrom(host)))).toBe("pt-BR");
    expect(labelledName(host.querySelector("button[aria-labelledby]"))).toBe("Options for Sistemas distribuídos");

    // A mesma tela, agora em português, sem desmontar o app.
    showApp("#/hoje", data, "pt");
    expect(document.documentElement.lang).toBe("pt-BR");
    expect(textOf(byText("p", ptContent.rationale)) && langOf(byText("p", ptContent.rationale))).toBe("pt-BR");
    expect(langOf(byText("[data-session-row='r'] span span", "Replicação com líder"))).toBe("pt-BR");
    expect(byText("[data-session-row='r'] span span", "Revisão:").hasAttribute("lang")).toBe(false);
    expect(textOf(host.querySelector("h1"))).toBe("Agora");
  });
});

function courseIdFrom(container: HTMLElement): string {
  const link = container.querySelector('a[href="#/estudo/sd"]');
  return link?.getAttribute("aria-labelledby")?.split(" ")[0] ?? "";
}

describe("interface em português, conteúdo em inglês", () => {
  let data: Fixtures;
  beforeEach(() => {
    data = fixtures(enContent);
  });

  it("Agora: passo, foco, justificativa e itens da sessão", async () => {
    showApp("#/hoje", data, "pt");
    const courseLink = host.querySelector('a[href="#/estudo/sd"]');
    const [titleId] = courseLink?.getAttribute("aria-labelledby")?.split(" ") ?? [];
    expect(langOf(document.getElementById(titleId ?? ""))).toBe("en-US");
    expect(labelledName(courseLink)).toMatch(/^Distributed systems, 1 de 3 aulas/);
    const options = [...host.querySelectorAll("button[aria-labelledby]")].find((button) => labelledName(button) === "Opções de Distributed systems");
    expect(options).toBeDefined();
    const optionParts = (options?.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id));
    expect(optionParts.map((part) => [textOf(part), langOf(part)])).toEqual([["Opções de", null], ["Distributed systems", "en-US"]]);

    expect(langOf(byText("p", enContent.rationale))).toBe("en-US");
    expect(langOf(byText("[data-session-row='r'] span span", "Leader replication"))).toBe("en-US");
    expect(byText("[data-session-row='r'] span span", "Revisão:").hasAttribute("lang")).toBe(false);
    expect(langOf(byText("[data-session-row='l'] span span", "Queues and idempotency"))).toBe("en-US");
    expect(langOf(byText("[data-session-row='l'] [class*='subtitle'] span", "Reprocess items without charging twice"))).toBe("en-US");
    expect(byText("[data-session-row='l'] [class*='subtitle'] span", "Aula 02 · ").hasAttribute("lang")).toBe(false);

    const step = host.querySelector("main h2");
    expect(langOf(byText("main h2 span", "Leader replication"))).toBe("en-US");
    expect(step?.hasAttribute("lang")).toBe(false);
    expect(langOf(byText("main dd span", "Consensus"))).toBe("en-US");
    expect(langOf(byText("main dd a[href='#/estudo/sd']", "Distributed systems"))).toBe("en-US");

    expect(await axeSerious("Agora em português com conteúdo em inglês")).toEqual([]);
  });

  it("Conversa e Estudo: mensagens e atividade em inglês", async () => {
    showApp("#/orientador", data, "pt");
    expect(langOf(byText("[class*='user']", enContent.user))).toBe("en-US");
    expect(langOf(byText("p", enContent.assistant.split("\n\n")[0]!))).toBe("en-US");
    expect(langOf(byText("th", "Term"))).toBe("en-US");
    expect(langOf(byText("td", "Pure function"))).toBe("en-US");
    expect(langOf(byText("td", "Same input, same output"))).toBe("en-US");
    const tableTitle = [...host.querySelectorAll("div span")].find((span) => span.textContent === "Tabela");
    expect(tableTitle?.closest("[lang]")?.tagName).toBe("HTML");
    expect(langOf(byText("details span span", enContent.stepLabel))).toBe("en-US");
    expect(langOf(byText("details small", enContent.stepDetail))).toBe("en-US");
    expect(await axeSerious("Conversa em português com conteúdo em inglês")).toEqual([]);

    showApp("#/estudo/sd?lesson=02-filas", data, "pt");
    const heading = host.querySelector("h1");
    expect(textOf(heading)).toBe("Distributed systems");
    expect(langOf(heading)).toBe("en-US");
    expect(langOf(byText("ol h2 [class*='title']", "Consensus"))).toBe("en-US");
    expect(host.querySelector("ol h2 [class*='status'][lang]")).toBeNull();
    const chipTitle = host.querySelector("[class*='chip'] span[lang]");
    expect(textOf(chipTitle)).toBe("Leader replication");
    expect(langOf(chipTitle)).toBe("en-US");
    expect(await axeSerious("Estudo em português com conteúdo em inglês")).toEqual([]);
  });

  it("Guardados: faixa, cartões, guardados e andamento em inglês; nome próprio curto herda", async () => {
    showApp("#/quadro", data, "pt");
    const section = host.querySelector("section[aria-labelledby]");
    const heading = section ? document.getElementById(section.getAttribute("aria-labelledby") ?? "") : null;
    expect(textOf(heading)).toBe("Distributed systems");
    expect(langOf(heading)).toBe("en-US");
    expect(langOf(byText("a[href='#/aula/sd/02-filas'] span[class*='title']", "Leader replication"))).toBe("en-US");
    expect(langOf(byText("span[class*='title']", "Consensus"))).toBe("en-US");
    expect(langOf(byText("span[class*='title']", "Hexagonal architecture"))).toBe("en-US");
    expect(byText("span[class*='title']", "Kafka").hasAttribute("lang")).toBe(false);

    const facts = [...host.querySelectorAll("dl > *")];
    const courseTitle = facts[facts.findIndex((item) => item.tagName === "DT" && item.textContent === "Estudo") + 1];
    expect(textOf(courseTitle)).toBe("Distributed systems");
    expect(langOf(courseTitle)).toBe("en-US");
    expect(langOf(byText("aside a[href='#/estudo/sd'] span span", "Quorum"))).toBe("en-US");
    expect(langOf(byText("aside a[href='#/estudo/sd'] span span", "Distributed systems"))).toBe("en-US");

    expect(await axeSerious("Guardados em português com conteúdo em inglês")).toEqual([]);
  });

  it("Configurações: só o link do curso na lateral é conteúdo", async () => {
    showApp("#/configuracoes", data, "pt");
    const [titleId] = host.querySelector('a[href="#/estudo/sd"]')?.getAttribute("aria-labelledby")?.split(" ") ?? [];
    expect(langOf(document.getElementById(titleId ?? ""))).toBe("en-US");
    expect(textOf(host.querySelector("h1"))).toBe("Configurações");
    expect(await axeSerious("Configurações em português com conteúdo em inglês")).toEqual([]);
  });
});






