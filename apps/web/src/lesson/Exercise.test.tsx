import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Exercise } from "./Exercise.tsx";

function render(exercise: Parameters<typeof Exercise>[0]["exercise"]) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Exercise courseId="sd" lessonId="02-filas" exercise={exercise} onRevealed={() => {}} />
    </QueryClientProvider>,
  );
}

describe("Exercise", () => {
  it("mostra as opções numeradas, o campo de justificativa e os botões de certeza, sem nota nem régua", () => {
    const html = render({ kind: "decidir", prompt: "O que fazer?", options: ["A", "B"], answerLabel: "Por quê" });
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain("<kbd");
    expect(html).toContain("Por quê");
    expect(html).toContain("Chutando");
    expect(html).toContain("Acho que sei");
    expect(html).toContain("Tenho certeza");
    expect(html).not.toContain("Enviar resposta");
    expect(html).not.toContain("Nesta fase não há nota");
    expect(html).not.toContain("Nota:");
    expect(html).not.toContain("Resposta esperada");
  });

  it("usa um textarea quando não há opções", () => {
    const html = render({ kind: "explicar", prompt: "Explique." });
    expect(html).toContain("<textarea");
    expect(html).not.toContain("radiogroup");
  });
});
