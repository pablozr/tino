import type { CriterionResult } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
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

  it("em inglês mostra rótulos, critérios e vereditos em inglês", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <GradedAnswer text="Porque a fila repete, então grava a chave." criteria={criteria} />
      </LanguageContext>,
    );
    expect(html).toContain("Your answer · highlighted passages are the evidence the grader used");
    expect(html).toContain("Criteria");
    expect(html).toContain("Met");
    expect(html).toContain("Partial");
    expect(html).toContain("Not met");
    expect(html).toContain("No passage in the answer");
    expect(html).not.toContain("Parcial");
  });
});
