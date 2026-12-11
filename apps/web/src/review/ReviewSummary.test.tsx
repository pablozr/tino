import type { Assessment, ReviewItem } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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

describe("ReviewSummary", () => {
  it("mostra seleção conferida, texto pendente e texto corrigido, com o aviso do avaliador", () => {
    const html = renderToStaticMarkup(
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
    expect(html).toContain("1/2");
    expect(html).toContain("na seleção");
    expect(html).toContain("1 resposta de texto está com o avaliador");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Próxima");
  });

  it("o título é um h2 que pode receber o foco ao chegar do último cartão", () => {
    const html = renderToStaticMarkup(<ReviewSummary cards={cards} assessments={cards.map(() => undefined)} takeFocus />);
    expect(html).toMatch(/<h2 tabindex="-1"[^>]*>Revisão concluída<\/h2>/);
  });
});
