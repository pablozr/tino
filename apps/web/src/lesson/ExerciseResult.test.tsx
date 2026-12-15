import type { Assessment, CriterionResult } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ExerciseResult } from "./ExerciseResult.tsx";

function criterion(verdict: CriterionResult["verdict"]): CriterionResult {
  return { criterion: `critério ${verdict}`, verdict, evidence: verdict === "nao_atendido" ? "" : "trecho", justification: "porque sim" };
}

const base: Assessment = {
  id: "exemplo/01#exercise@2026-01-01T10:00:00.000Z",
  item: { target: "exercise", courseId: "exemplo", lessonId: "01-primeira" },
  answer: { option: 2, text: "trecho" },
  answeredAt: "2026-01-01T10:00:00.000Z",
  elapsedMs: 1000,
  status: "corrigida",
  score: 82,
  option: { chosen: 2, expected: 2, correct: true },
  criteria: [criterion("atendido"), criterion("atendido"), criterion("parcial"), criterion("nao_atendido")],
  gradedBy: { by: "grader", model: "m", runId: "r" },
  gradedAt: "2026-01-01T10:00:05.000Z",
};

describe("ExerciseResult", () => {
  it("corrigida mostra a nota, o título, a contagem e a origem da correção", () => {
    const html = renderToStaticMarkup(<ExerciseResult assessment={base} />);
    expect(html).toContain("82");
    expect(html).toContain("Corrigida · opção certa, texto 63");
    expect(html).toContain("<b>2</b>");
    expect(html).toContain("média 82");
    expect(html).toContain("avaliador separado");
  });

  it("pendente mostra a opção conferida e o texto aguardando, sem média", () => {
    const html = renderToStaticMarkup(<ExerciseResult assessment={{ ...base, status: "pendente", score: null, criteria: [], gradedBy: null, gradedAt: null }} />);
    expect(html).toContain("Correção pendente");
    expect(html).toContain("Opção certa");
    expect(html).toContain("Texto aguardando o avaliador");
    expect(html).not.toContain("média");
  });

  it("a nota pode receber o foco depois do envio, fora da ordem do Tab", () => {
    expect(renderToStaticMarkup(<ExerciseResult assessment={base} />)).toContain('tabindex="-1" aria-label="Nota"');
  });

  it("em inglês mostra título, média, contagem e rótulo de acessibilidade em inglês", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ExerciseResult assessment={base} />
      </LanguageContext>,
    );
    expect(html).toContain("Graded · correct option, text 63");
    expect(html).toContain("average 82");
    expect(html).toContain('aria-label="Grade 82 out of 100"');
    expect(html).toContain("</b> met");
    expect(html).toContain("</b> partial");
    expect(html).toContain("</b> not met");
    expect(html).toContain("graded by a separate grader");
    expect(html).not.toContain("Corrigida");
  });
});
