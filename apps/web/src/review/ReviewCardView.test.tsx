import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReviewItem } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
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

function render(card: ReviewItem["cards"][number], language: "pt" | "en" = "pt") {
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={new QueryClient()}>
        <ReviewCardView card={card} item={item} result={undefined} isLast={false} onAnswered={() => {}} onNext={() => {}} />
      </QueryClientProvider>
    </LanguageContext>,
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

  it("mostra como código o que vem entre crases na pergunta e nas opções", () => {
    const html = render({ id: "a", kind: "selecao", prompt: "Leia:\n\n```js\nawait a();\n```\n\nO que falha?", options: ["`a()`", "y"], status: "pending" });
    expect(html).toMatch(/<code[^>]*>await a\(\);<\/code>/);
    expect(html).toMatch(/<code[^>]*>a\(\)<\/code>/);
    expect(html).not.toContain("`");
  });

  it("cartão de texto mostra os três botões de certeza e o Não sei", () => {
    const html = render({ id: "b", kind: "texto", prompt: "Explique.", status: "pending" });
    expect(html).toContain("Chutando");
    expect(html).toContain("Tenho certeza");
    expect(html).toContain("Não sei");
    expect(html).not.toContain("Responder");
  });

  it("cartão de seleção: só uma opção no Tab, e cada número anunciado como atalho", () => {
    const html = render({ id: "a", kind: "selecao", prompt: "Qual?", options: ["x", "y"], status: "pending" });
    expect(html.match(/role="radio"[^>]*tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/role="radio"[^>]*aria-keyshortcuts="2"/);
    expect(html).not.toMatch(/<kbd class="[^"]*">1<\/kbd>/);
  });

  it("cartão de texto anuncia o Ctrl+. do Não sei", () => {
    const html = render({ id: "b", kind: "texto", prompt: "Explique.", status: "pending" });
    expect(html).toContain('aria-keyshortcuts="Control+."');
  });

  it("em inglês mostra os rótulos, opções e campos em inglês", () => {
    const selection = render({ id: "a", kind: "selecao", prompt: "Which?", options: ["x", "y"], status: "pending" }, "en");
    expect(selection).toContain("Multiple choice · checked right away");
    expect(selection).toContain('aria-label="Options"');
    expect(selection).toContain("Guessing");
    expect(selection).toContain("I think I know");
    expect(selection).not.toContain("Chutando");

    const written = render({ id: "b", kind: "texto", prompt: "Explain.", status: "pending" }, "en");
    expect(written).toContain("Written · graded at the end");
    expect(written).toContain('placeholder="Write in your own words"');
    expect(written).not.toContain("Não sei");
  });
});
