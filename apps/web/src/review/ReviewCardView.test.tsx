import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReviewItem } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReviewCardView } from "./ReviewCardView.tsx";

const item: ReviewItem = {
  id: "r1",
  kind: "review",
  status: "pending",
  lessonRef: { courseId: "c", lessonId: "l" },
  title: "Revisão",
  minutes: 5,
  cards: [],
};

function render(card: ReviewItem["cards"][number]) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ReviewCardView card={card} item={item} result={undefined} isLast={false} onAnswered={() => {}} onNext={() => {}} />
    </QueryClientProvider>,
  );
}

describe("ReviewCardView", () => {
  it("cartão de seleção sem opção marcada mostra os três botões de certeza desabilitados", () => {
    const html = render({ id: "a", kind: "selecao", prompt: "Qual?", options: ["x", "y"], status: "pending" });
    expect(html).toContain("Chutando");
    expect(html).toContain("Acho que sei");
    expect(html).toContain("Tenho certeza");
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });

  it("cartão de texto mostra os três botões de certeza e o Não sei", () => {
    const html = render({ id: "b", kind: "texto", prompt: "Explique.", status: "pending" });
    expect(html).toContain("Chutando");
    expect(html).toContain("Tenho certeza");
    expect(html).toContain("Não sei");
    expect(html).not.toContain("Responder");
  });
});
