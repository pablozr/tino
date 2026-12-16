// @vitest-environment happy-dom
// Card 376: as barras de progresso da Revisão e da aula precisam de nome acessível em pt e en.
import type { LessonResponse, ReviewItem, TodayResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axe from "axe-core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "./api/query-keys.ts";
import { LanguageContext } from "./language/language.ts";
import { LessonScreen } from "./lesson/LessonScreen.tsx";
import { ReviewScreen } from "./review/ReviewScreen.tsx";

const ref = { courseId: "sd", lessonId: "02-filas" };
const review: ReviewItem = {
  id: "rev",
  kind: "review",
  title: "Revisão de filas",
  minutes: 5,
  status: "pending",
  lessonRef: ref,
  cards: [
    { id: "c1", kind: "texto", prompt: "O que é idempotência?", status: "answered" },
    { id: "c2", kind: "selecao", prompt: "Qual garantia a fila oferece?", options: ["Exatamente uma", "Pelo menos uma"], status: "pending" },
  ],
};
const today: TodayResponse = {
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  session: {
    version: 1,
    date: "2026-12-11",
    source: "agent",
    rationale: "Revisão primeiro.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      { id: "l", kind: "lesson", title: "Filas", minutes: 15, status: "pending", lessonRef: ref },
      { ...review, status: "pending" },
    ],
  },
};
const lesson: LessonResponse = {
  courseId: "sd",
  courseTitle: "Sistemas distribuídos",
  fileName: "02-filas.md",
  filePath: "C:/cofre-ficticio/estudos/sd/02-filas.md",
  completedAt: null,
  exerciseResult: null,
  lesson: {
    id: "02-filas",
    title: "Filas e idempotência",
    summary: "reprocessar sem cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura.",
    minutes: 15,
    explanation: "Texto da explicação.",
    example: "Um exemplo curto.",
    exercise: { kind: "decidir", prompt: "O que vai no consumidor?", options: ["Nada", "Uma chave"] },
  },
};

function renderReview(language: "pt" | "en") {
  const client = new QueryClient();
  client.setQueryData(queryKeys.today, today);
  client.setQueryData([...queryKeys.reviewAssessments, ref.courseId, ref.lessonId], { assessments: [] });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <ReviewScreen courseId={ref.courseId} lessonId={ref.lessonId} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

function renderLesson(language: "pt" | "en") {
  const client = new QueryClient();
  client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], lesson);
  client.setQueryData(queryKeys.today, today);
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <LessonScreen courseId={ref.courseId} lessonId={ref.lessonId} fromToday />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

async function progressbarViolations(html: string) {
  document.body.innerHTML = html;
  const result = await axe.run(document, { runOnly: { type: "rule", values: ["aria-progressbar-name"] } });
  expect(result.passes.map((rule) => rule.id)).toContain("aria-progressbar-name");
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(", ")}`);
}

describe("barras de progresso com nome acessível (card 376)", () => {
  it.each([
    ["Revisão pt", renderReview("pt"), "Progresso da revisão"],
    ["Revisão en", renderReview("en"), "Review progress"],
    ["Aula pt", renderLesson("pt"), "Progresso da sessão"],
    ["Aula en", renderLesson("en"), "Session progress"],
  ])("%s tem nome e valor", async (_scene, html, label) => {
    expect(html).toContain('role="progressbar"');
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).toMatch(/aria-valuenow="\d+"/);
    expect(await progressbarViolations(html)).toEqual([]);
  });
});
