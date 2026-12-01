import type { CriterionResult } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GradedAnswer } from "./GradedAnswer.tsx";

const criteria: CriterionResult[] = [
  { criterion: "Reconhece a repetição", verdict: "atendido", evidence: "a fila repete", justification: "Citou a repetição." },
  { criterion: "Explica a chave", verdict: "parcial", evidence: "grava a chave", justification: "Falta dizer onde grava." },
  { criterion: "Transação única", verdict: "nao_atendido", evidence: "", justification: "Não falou de transação." },
];

describe("GradedAnswer", () => {
  it("marca a evidência, mostra os vereditos e só explica o que não foi atendido por inteiro", () => {
    const html = renderToStaticMarkup(<GradedAnswer text="Porque a fila repete, então grava a chave." criteria={criteria} />);
    expect(html).toContain("<mark");
    expect(html).toContain("<sup>1</sup>");
    expect(html).toContain("Parcial");
    expect(html).toContain("Falta dizer onde grava.");
    expect(html).toContain("Sem trecho na resposta");
    expect(html).not.toContain("Citou a repetição.");
  });
});
