// @vitest-environment happy-dom
// Card 397: aula, trilha, revisão, pergunta rápida e ações da conversa dizem o idioma do conteúdo, inclusive o do texto curto,
// e os rótulos da interface ficam com o idioma da interface. Conferido com conteúdo em português e em inglês, sempre na interface contrária.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentAction, Language, LessonResponse, ReviewItem, SubmitExerciseResponse, TodayResponse, Trail } from "@tino/core";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LessonScreen } from "../lesson/LessonScreen.tsx";
import { ReviewScreen } from "../review/ReviewScreen.tsx";
import { RecallPanel } from "../today/RecallPanel.tsx";
import { TrailScreen } from "../trail/TrailScreen.tsx";
import { ActionRows } from "../tutor/ActionRows.tsx";
import { LanguageContext, locales } from "./language.ts";

const texts = {
  pt: {
    course: "Sistemas distribuídos",
    lesson: "Replicação",
    objective: "Escolher quando ler de uma réplica.",
    section: "Atraso",
    body: "A réplica recebe as mudanças depois do líder.",
    subsection: "Na prática",
    example: "Um leitor vê o pedido antigo por alguns segundos.",
    prompt: "Qual leitura precisa vir do líder?",
    context: "O cliente acabou de pagar e abre a lista de pedidos.",
    options: ["Saldo", "Feed"],
    answer: "Escolhi o saldo porque ele não pode atrasar.",
    quote: "ele não pode atrasar",
    criterion: "Diz qual leitura não pode atrasar",
    why: "Faltou dizer o que acontece com o cliente.",
    rubric: "O saldo precisa do valor mais novo.",
    gap: "o feed também pode confundir o cliente",
    followUp: "E se a réplica cair?",
    reply: "Leio do líder até ela voltar.",
    check: "O que é atraso de réplica?",
    checkAnswer: "É o tempo até a mudança chegar.",
    unit: "Introdução",
    node: "Rede",
    locked: "Quórum",
    fragile: "Filas",
    mistake: "Confunde fila com tópico",
    card: "Por que a réplica atrasa?",
    choice: "Quem aceita escritas?",
    action: "Aula sobre replicação com líder",
  },
  en: {
    course: "Distributed systems",
    lesson: "Replication",
    objective: "Choose when to read from a replica.",
    section: "Lag",
    body: "The replica receives the changes after the leader.",
    subsection: "In practice",
    example: "A reader sees the old order for a few seconds.",
    prompt: "Which read must come from the leader?",
    context: "The customer has just paid and opens the list of orders.",
    options: ["Balance", "Feed"],
    answer: "I chose the balance because it cannot be late.",
    quote: "it cannot be late",
    criterion: "Says which read cannot be late",
    why: "It did not say what happens to the customer.",
    rubric: "The balance needs the newest value.",
    gap: "the feed can also confuse the customer",
    followUp: "What if the replica goes down?",
    reply: "I read from the leader until it is back.",
    check: "What is replica lag?",
    checkAnswer: "It is the time until the change arrives.",
    unit: "Introduction",
    node: "Networks",
    locked: "Quorum",
    fragile: "Queues",
    mistake: "Mixes up the queue and the topic",
    card: "Why does the replica lag?",
    choice: "Who accepts writes?",
    action: "Lesson about the leader and its followers",
  },
} satisfies Record<Language, unknown>;

const ui = {
  pt: { review: "Revisão:", example: "Exemplo", exercise: "Exercício: Decidir", course: "Trilha de", locked: "trancado", needs: "precisa de:", unit: "Unidade 1:", gap: "não se sustenta:", second: "Sua segunda resposta:", today: "Hoje", why: "Por quê:", met: "Parcial", show: "Mostrar resposta" },
  en: { review: "Review:", example: "Example", exercise: "Exercise: Decide", course: "Learning path for", locked: "locked", needs: "needs:", unit: "Unit 1:", gap: "doesn't hold up:", second: "Your second answer:", today: "Today", why: "Why:", met: "Partial", show: "Show answer" },
} satisfies Record<Language, unknown>;

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  // O mapa rola até o próximo passo ao abrir; o happy-dom não tem isso no SVG.
  Element.prototype.scrollIntoView ??= () => {};
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.documentElement.lang = "";
  vi.unstubAllGlobals();
});

async function show(screen: ReactNode, language: Language, data: [readonly unknown[], unknown][] = []) {
  document.documentElement.lang = locales[language];
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  for (const [key, value] of data) client.setQueryData(key, value);
  await act(async () =>
    root.render(
      <LanguageContext value={language}>
        <QueryClientProvider client={client}>{screen}</QueryClientProvider>
      </LanguageContext>,
    ),
  );
}

/** O `lang` que o leitor de tela encontra em cada lugar onde o texto aparece. */
function langsOf(text: string): string[] {
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (walker.nextNode()) {
    const value = (walker.currentNode.textContent ?? "").trim();
    if (value === text || value === `${text},` || value === `“${text}”`) found.push(walker.currentNode.parentElement?.closest("[lang]")?.getAttribute("lang") ?? "");
  }
  return found;
}

function expectLang(lang: string, ...all: string[]) {
  for (const text of all) {
    const found = langsOf(text);
    expect(found.length, `"${text}" não está na tela`).toBeGreaterThan(0);
    expect(new Set(found), text).toEqual(new Set([lang]));
  }
}

/** O nome que `aria-labelledby` monta, lido do jeito do navegador: as partes separadas por espaço. */
function nameOf(element: Element | null): string {
  return (element?.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" ");
}

function today(item: ReviewItem): TodayResponse {
  return {
    needsInterview: false,
    andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
    session: { version: 1, date: "2026-12-11", source: "agent", rationale: "", notice: null, generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null }, items: [item] },
  };
}

describe.each([
  { content: "pt", language: "en" },
  { content: "en", language: "pt" },
] as const)("conteúdo em $content com a interface em $language", ({ content, language }) => {
  const c = texts[content];
  const t = ui[language];
  const contentTag = locales[content];
  const uiTag = locales[language];

  const result: SubmitExerciseResponse = {
    assessment: {
      id: "a1",
      item: { target: "exercise", courseId: "sd", lessonId: "04" },
      answer: { option: 1, text: c.answer },
      option: { chosen: 1, correct: true },
      elapsedMs: 1000,
      answeredAt: "2026-12-11T10:00:00.000Z",
      status: "corrigida",
      criteria: [{ criterion: c.criterion, verdict: "parcial", justification: c.why, evidence: c.quote }],
      score: 50,
      gradedBy: { by: "core" },
      gradedAt: "2026-12-11T10:00:01.000Z",
      followUp: {
        steps: [{ quote: c.quote, gap: c.gap }],
        question: c.followUp,
        reply: { text: c.reply, answeredAt: "2026-12-11T10:01:00.000Z", verdict: "fechou" },
      },
    } as unknown as SubmitExerciseResponse["assessment"],
    rubric: { expectedOption: 1, criteria: [c.criterion], explanation: c.rubric } as SubmitExerciseResponse["rubric"],
  };
  const lesson = (exerciseResult: SubmitExerciseResponse | null): LessonResponse => ({
    courseId: "sd",
    courseTitle: c.course,
    fileName: "04.md",
    filePath: "C:/cofre-ficticio/estudos/sd/04.md",
    completedAt: null,
    exerciseResult,
    lesson: {
      id: "04",
      title: c.lesson,
      summary: "",
      objective: c.objective,
      minutes: 10,
      explanation: `${c.body}\n\n### ${c.section}\n\n#### ${c.subsection}\n\n${c.body}`,
      example: c.example,
      exercise: { kind: "decidir", prompt: c.prompt, context: c.context, options: c.options },
      check: { question: c.check, answer: c.checkAnswer },
    },
  });
  const openLesson = (data: LessonResponse) => show(<LessonScreen courseId="sd" lessonId="04" fromToday={false} />, language, [[[...queryKeys.lesson, "sd", "04"], data]]);

  it("a aula marca título, seções, exercício e opções curtas", async () => {
    await openLesson(lesson(null));
    expect(host.querySelector("h1")?.lang).toBe(contentTag);
    expectLang(contentTag, c.course, c.lesson, c.objective, c.body, c.section, c.subsection, c.example, c.prompt, c.context, ...c.options, c.check);
    expectLang(uiTag, t.example, t.exercise);
    const reveal = [...host.querySelectorAll("button")].find((button) => button.textContent === t.show);
    await act(async () => reveal?.click());
    expectLang(contentTag, c.checkAnswer);
  });

  it("a correção marca resposta, critérios e raciocínio, e deixa os vereditos na interface", async () => {
    await openLesson(lesson(result));
    expectLang(contentTag, c.criterion, c.why, c.rubric, c.gap, c.reply, c.options[0]!);
    expect(host.querySelector("q")?.lang).toBe(contentTag);
    expectLang(uiTag, t.gap, t.second, t.met);
  });

  it("a pergunta sobre o raciocínio leva o idioma dela", async () => {
    const { reply: _reply, ...open } = result.assessment.followUp!;
    await openLesson(lesson({ ...result, assessment: { ...result.assessment, followUp: open } }));
    const question = document.getElementById(host.querySelector("textarea")?.getAttribute("aria-labelledby") ?? "");
    expect(question?.textContent).toContain(c.followUp);
    expect(question?.lang).toBe(contentTag);
  });

  it("a trilha marca curso, unidades e conceitos, e o estado fica na interface", async () => {
    const trail: Trail = {
      courseId: "sd",
      title: c.course,
      mapped: "full",
      next: null,
      units: [
        {
          lessonId: "01",
          title: c.unit,
          written: true,
          nodes: [
            { id: "rede", label: c.node, state: "firme", requires: [], lessonOnly: false },
            { id: "filas", label: c.fragile, state: "fragil", requires: [], lessonOnly: false },
            { id: "quorum", label: c.locked, state: "trancado", requires: ["filas"], lessonOnly: false },
          ],
        },
      ],
    };
    const mistakes = [{ id: "m", label: c.mistake, count: 2, lessons: [{ lessonId: "01" }] }];
    await show(<TrailScreen courseId="sd" />, language, [
      [[...queryKeys.trail, "sd"], trail],
      [[...queryKeys.mistakes, "sd"], { mistakes }],
    ]);
    expectLang(contentTag, c.course, c.unit, c.node, c.fragile, c.locked, c.mistake);
    expectLang(uiTag, t.course, t.unit, t.locked);
    expect(nameOf(host.querySelector("svg"))).toBe(`${t.course} ${c.course}`);

    const locked = host.querySelector<SVGGElement>('svg [role="button"]');
    expect(nameOf(locked)).toBe(`${c.locked}, ${t.locked}`);
    await act(async () => locked?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const hint = host.querySelector('p[role="status"]');
    expect(hint?.textContent).toBe(`${c.locked} ${t.needs} ${c.fragile}`);
    expect([...(hint?.querySelectorAll("[lang]") ?? [])].map((part) => part.getAttribute("lang"))).toEqual([contentTag, contentTag]);
  });

  const review = (cards: ReviewItem["cards"]): ReviewItem => ({ id: "r", kind: "review", title: `${t.review} ${c.lesson}`, minutes: 5, status: "pending", lessonRef: { courseId: "sd", lessonId: "04" }, cards });
  const openReview = (cards: ReviewItem["cards"]) =>
    show(<ReviewScreen courseId="sd" lessonId="04" />, language, [
      [queryKeys.today, today(review(cards))],
      [[...queryKeys.reviewAssessments, "sd", "04"], { assessments: [] }],
    ]);

  it("na revisão escrita, o nome do campo é a pergunta", async () => {
    await openReview([{ id: "c1", kind: "texto", prompt: c.card, status: "pending" }]);
    const field = host.querySelector("textarea");
    expect(nameOf(field)).toBe(c.card);
    expectLang(contentTag, c.lesson, c.card);
    expectLang(uiTag, t.review, t.today);
    expect(host.querySelector("h1")?.textContent).toBe(`${t.review} ${c.lesson}`);
  });

  it("a revisão de escolha e o resumo marcam pergunta e opções", async () => {
    const card = { id: "c1", kind: "selecao" as const, prompt: c.choice, options: c.options };
    await openReview([{ ...card, status: "pending" }]);
    expectLang(contentTag, c.choice, ...c.options);
    await act(async () => root.render(null));
    await openReview([{ ...card, status: "answered" }]);
    expectLang(contentTag, c.choice);
  });

  it("a pergunta rápida e as ações da conversa marcam só o conteúdo", async () => {
    const actions: AgentAction[] = [{ verb: "created", target: "lesson", label: c.action } as AgentAction];
    await show(<><RecallPanel question={c.check} answer={c.checkAnswer} onNext={() => {}} /><ActionRows actions={actions} /></>, language);
    expectLang(contentTag, c.check, c.action);
    const reveal = [...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith(t.show));
    expect(reveal?.closest("[lang]")?.getAttribute("lang")).toBe(uiTag);
    await act(async () => reveal?.click());
    expectLang(contentTag, c.checkAnswer);
  });
});
