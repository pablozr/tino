import { describe, expect, it } from "vitest";
import { lessonOutline } from "./outline.ts";

describe("lessonOutline", () => {
  it("lista os ### da explicação e fecha com exemplo, exercício e checagem", () => {
    const outline = lessonOutline("Intro\n\n### Entrega pelo menos uma vez\ntexto\n### O que é idempotência\n", "decidir", true);
    expect(outline).toEqual([
      { anchor: "entrega-pelo-menos-uma-vez", label: "Entrega pelo menos uma vez", line: 3 },
      { anchor: "o-que-e-idempotencia", label: "O que é idempotência", line: 5 },
      { anchor: "exemplo", label: "Exemplo" },
      { anchor: "exercicio", label: "Exercício: Decidir" },
      { anchor: "checagem", label: "Checagem" },
    ]);
  });

  it("evita colisões com as âncoras fixas e entre títulos iguais", () => {
    const outline = lessonOutline("### Exemplo\n### Exemplo\n", "prever", false);
    expect(outline.map((entry) => entry.anchor)).toEqual(["exemplo-2", "exemplo-3", "exemplo", "exercicio"]);
  });

  it("ignora ### dentro de bloco de código", () => {
    const outline = lessonOutline("```md\n### falso\n```\n### Verdadeiro\n", "revisar", false);
    expect(outline.map((entry) => entry.label)).toEqual(["Verdadeiro", "Exemplo", "Exercício: Revisar"]);
  });
});
