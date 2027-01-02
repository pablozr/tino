import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Assessment, ReviewItem } from "@tino/core";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ReviewSummary } from "./ReviewSummary.tsx";

function assessment(cardId: string, fields: Partial<Assessment>): Assessment {
  return {
    id: cardId,
    item: { target: "card", courseId: "c", lessonId: "l", cardId },
    answer: { text: "" },
    answeredAt: "2026-01-01T10:00:00.000Z",
    elapsedMs: 30000,
    status: "corrigida",
    score: 100,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: "2026-01-01T10:00:00.000Z",
    ...fields,
  };
}

const cards: ReviewItem["cards"] = [
  { id: "a", kind: "selecao", prompt: "Pergunta A", options: ["x", "y"], status: "answered" },
  { id: "b", kind: "selecao", prompt: "Pergunta B", options: ["x", "y"], status: "answered" },
  { id: "c", kind: "texto", prompt: "Pergunta C", status: "answered" },
  { id: "d", kind: "texto", prompt: "Pergunta D", status: "answered" },
];

const render = (node: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

describe("ReviewSummary", () => {
  it("mostra a pergunta com código sem as crases", () => {
    const html = render(<ReviewSummary cards={[{ id: "a", kind: "texto", prompt: "Leia:\n```js\nawait a();\n```", status: "answered" }]} assessments={[]} />);
    expect(html).toMatch(/<code[^>]*>await a\(\);<\/code>/);
    expect(html).not.toContain("`");
  });

  it("mostra seleção conferida, texto pendente e texto corrigido, com o aviso do que falta corrigir", () => {
    const html = render(
      <ReviewSummary
        cards={cards}
        assessments={[
          assessment("a", { score: 100 }),
          assessment("b", { score: 0 }),
          assessment("c", { status: "pendente", score: null, gradedBy: null, gradedAt: null }),
          assessment("d", {
            score: 50,
            criteria: [{ criterion: "Critério", verdict: "parcial", evidence: "trecho", justification: "Falta algo." }],
          }),
        ]}
      />,
    );
    expect(html).toContain("Certa");
    expect(html).toContain("Errada");
    expect(html).toContain("Correção pendente");
    expect(html).toContain("Nota 50");
    expect(html).toContain("Escolha: 1 certo de 2 · Texto: 1 corrigido, 1 ainda sem nota");
    expect(html).not.toContain("na seleção");
    expect(html).toContain("1 resposta de texto ainda está sem nota");
    expect(html).toContain("Voltar a Agora");
    expect(html).not.toContain("Próxima");
  });

  it("com cartões de escolha e de texto em correção, o placar não mostra fração ambígua (card 205)", () => {
    const mixed: ReviewItem["cards"] = [cards[0]!, cards[2]!, cards[3]!];
    const pending = { status: "pendente" as const, score: null, gradedBy: null, gradedAt: null };
    const html = render(
      <ReviewSummary cards={mixed} assessments={[assessment("a", { score: 100 }), assessment("c", pending), assessment("d", pending)]} />,
    );
    expect(html).toContain("<b>1</b><small>certo</small>");
    expect(html).not.toMatch(/\d+\/\d+/);
    expect(html).toContain("Escolha: 1 certo de 1 · Texto: 2 ainda sem nota");
    expect(html).toContain("2 respostas de texto ainda estão sem nota");
  });

  it("com tudo corrigido, a fração conta todos os cartões e o placar por tipo continua", () => {
    const html = render(
      <ReviewSummary
        cards={cards}
        assessments={[assessment("a", { score: 100 }), assessment("b", { score: 0 }), assessment("c", { score: 100 }), assessment("d", { score: 100 })]}
      />,
    );
    expect(html).toContain("<b>3/4</b><small>certos</small>");
    expect(html).toContain("Escolha: 1 certo de 2 · Texto: 2 corrigidos");
  });

  it("só com cartões de escolha não há placar por tipo", () => {
    const html = render(
      <ReviewSummary cards={cards.slice(0, 2)} assessments={[assessment("a", { score: 100 }), assessment("b", { score: 100 })]} />,
    );
    expect(html).toContain("<b>2/2</b><small>certos</small>");
    expect(html).not.toContain("Escolha:");
  });

  it("o título é um h2 que pode receber o foco ao chegar do último cartão", () => {
    const html = render(<ReviewSummary cards={cards} assessments={cards.map(() => undefined)} takeFocus />);
    expect(html).toMatch(/<h2 tabindex="-1"[^>]*>Revisão concluída<\/h2>/);
  });

  it("em inglês mostra o resumo, o placar e o aviso do avaliador em inglês", () => {
    const html = render(
      <LanguageContext value="en">
        <ReviewSummary
          cards={cards}
          assessments={[
            assessment("a", { score: 100 }),
            assessment("b", { score: 0 }),
            assessment("c", { status: "pendente", score: null, gradedBy: null, gradedAt: null }),
            assessment("d", {
              score: 50,
              criteria: [{ criterion: "Criterion", verdict: "parcial", evidence: "excerpt", justification: "Missing something." }],
            }),
          ]}
        />
      </LanguageContext>,
    );
    expect(html).toContain("Review complete");
    expect(html).toContain("Correct");
    expect(html).toContain("Wrong");
    expect(html).toContain("Grading pending");
    expect(html).toContain("Grade 50");
    expect(html).toContain("Multiple choice: 1 of 2 correct · Written: 1 graded, 1 not graded yet");
    expect(html).toContain("1 written answer has no grade yet");
    expect(html).toContain("Back to Now");
    expect(html).not.toContain("Revisão concluída");
  });
});
