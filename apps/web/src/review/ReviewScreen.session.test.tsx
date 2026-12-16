import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReviewItem, TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { ReviewScreen } from "./ReviewScreen.tsx";

const review: ReviewItem = {
  id: "rev",
  kind: "review",
  title: "Revisão de filas",
  minutes: 5,
  status: "pending",
  lessonRef: { courseId: "sd", lessonId: "02-filas" },
  cards: [
    { id: "c1", kind: "texto", prompt: "Para que serve a chave de idempotência?", status: "answered" },
    { id: "c2", kind: "selecao", prompt: "Qual garantia a fila oferece?", options: ["Exatamente uma", "Pelo menos uma"], status: "pending" },
  ],
};

function today(items: ReviewItem[]): TodayResponse {
  return {
    needsInterview: false,
    andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
    session: {
      version: 1,
      date: "2026-12-11",
      source: "agent",
      rationale: "Revisão primeiro.",
      notice: null,
      generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
      items,
    },
  };
}

function render(items: ReviewItem[], lessonId = "02-filas", language: "pt" | "en" = "pt") {
  const client = new QueryClient();
  client.setQueryData(queryKeys.today, today(items));
  client.setQueryData([...queryKeys.reviewAssessments, "sd", lessonId], { assessments: [] });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <ReviewScreen courseId="sd" lessonId={lessonId} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

describe("ReviewScreen com a revisão do dia", () => {
  it("começa no primeiro cartão pendente e mostra a posição entre todos", () => {
    const html = render([review]);
    expect(html).toContain("Revisão de filas");
    expect(html).toContain("Cartão 2 de 2");
    expect(html).toContain("Qual garantia a fila oferece?");
    expect(html).not.toContain("Para que serve a chave de idempotência?");
    expect(html).toContain("Sair");
    expect(html).toContain('href="#/hoje"');
  });

  it("sem cartões pendentes, vai direto ao resumo sem o Sair", () => {
    const html = render([{ ...review, cards: review.cards.map((card) => ({ ...card, status: "answered" as const })) }]);
    expect(html).not.toContain("Cartão ");
    expect(html).not.toContain("Sair");
    expect(html).toContain('role="progressbar"');
  });

  it("nomeia a barra de progresso e mantém o valor em português e em inglês", () => {
    const pt = render([review]);
    expect(pt).toContain('role="progressbar"');
    expect(pt).toContain('aria-label="Progresso da revisão"');
    expect(pt).toContain('aria-valuemin="0"');
    expect(pt).toContain('aria-valuemax="2"');
    expect(pt).toContain('aria-valuenow="0"');

    const en = render([review], "02-filas", "en");
    expect(en).toContain('aria-label="Review progress"');
    expect(en).toContain('aria-valuenow="0"');
  });

  it("revisão de outra aula: avisa e volta ao Hoje", () => {
    const html = render([review], "09-outra");
    expect(html).toContain("Esta revisão não está na sessão de hoje.");
    expect(html).toContain("Voltar ao Hoje");
  });
});
