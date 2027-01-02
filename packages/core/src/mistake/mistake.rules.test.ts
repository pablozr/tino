import { describe, expect, it } from "vitest";
import { sampleCards, sampleLesson } from "../lesson/lesson.test-data.ts";
import { assessmentMistake, declaredMistakes } from "./mistake.rules.ts";

describe("padrões declarados", () => {
  it("junta exercício e cartões, sem repetir id e ordenado por id", () => {
    const [selecao, ...resto] = sampleCards();
    const lesson = sampleLesson({
      exercise: {
        ...sampleLesson().exercise,
        rubric: {
          expectedOption: 2,
          criteria: ["c"],
          misconceptions: [
            { option: 1, id: "zeta", label: "Zeta" },
            { option: 3, id: "alfa", label: "Alfa do exercício" },
          ],
        },
      },
      cards: [{ ...selecao!, rubric: { ...selecao!.rubric, misconceptions: [{ option: 1, id: "alfa", label: "Alfa do cartão" }] } }, ...resto],
    });
    expect(declaredMistakes([lesson])).toEqual([
      { id: "alfa", label: "Alfa do exercício" },
      { id: "zeta", label: "Zeta" },
    ]);
  });

  it("inclui os do caso novo do cartão", () => {
    const [selecao, ...resto] = sampleCards();
    const variant = { prompt: "E aqui?", options: ["A", "B"], rubric: { expectedOption: 1, criteria: ["c"], misconceptions: [{ option: 2, id: "novo", label: "Novo" }] } };
    expect(declaredMistakes([sampleLesson({ cards: [{ ...selecao!, variant }, ...resto] })])).toEqual([{ id: "novo", label: "Novo" }]);
  });
});

describe("padrão de erro da avaliação", () => {
  const misconceptions = [{ option: 1, id: "opcao-ruim", label: "Opção ruim" }];
  const graded = { id: "do-corretor", label: "Do corretor" };

  it("a opção com padrão vira erro de opção", () => {
    expect(assessmentMistake({ misconceptions, chosen: 1, graded: null, score: 0 })).toEqual({ id: "opcao-ruim", label: "Opção ruim", source: "opcao" });
  });

  it("opção sem padrão e sem corretor não dá erro", () => {
    expect(assessmentMistake({ misconceptions, chosen: 2, graded: null, score: 0 })).toBeNull();
  });

  it("texto com nota baixa usa o padrão do corretor", () => {
    expect(assessmentMistake({ misconceptions: undefined, chosen: undefined, graded, score: 50 })).toEqual({ ...graded, source: "corretor" });
  });

  it("nota a partir de 80 não dá erro", () => {
    expect(assessmentMistake({ misconceptions: undefined, chosen: undefined, graded, score: 80 })).toBeNull();
  });

  it("a opção vence o corretor", () => {
    expect(assessmentMistake({ misconceptions, chosen: 1, graded, score: 30 })?.source).toBe("opcao");
  });

  it("opção sem padrão com corretor e nota 60 usa o corretor", () => {
    expect(assessmentMistake({ misconceptions, chosen: 2, graded, score: 60 })).toEqual({ ...graded, source: "corretor" });
  });
});
