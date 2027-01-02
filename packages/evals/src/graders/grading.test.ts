import { describe, expect, it } from "vitest";
import type { CriterionResult, GradeItem } from "@tino/core";
import { sampleCase, sampleObservation } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const item: GradeItem = {
  id: "ex-1",
  prompt: "Por que idempotência?",
  criteria: ["Cita reentrega", "Cita cobrança dupla"],
  answer: "A mensagem  pode ser reentregue\ne cobrar duas vezes.",
};
const kase = sampleCase({ suite: "grading", mode: "grade", turns: undefined, grade: { items: [item], knownMistakes: [] } });
const verdict = (v: CriterionResult["verdict"], evidence: string): CriterionResult => ({ criterion: "c", verdict: v, evidence, justification: "ok" });
const observed = (criteria: CriterionResult[], status: "graded" | "invalid" = "graded") =>
  sampleObservation({ mode: "grade", grading: { runId: "run-1", results: [status === "graded" ? { id: "ex-1", status, criteria, mistake: null, reasoning: null } : { id: "ex-1", status, problems: ["evidência inventada"] }] } });

describe("corretores da suíte grading", () => {
  it("grading-score-between usa a nota dos critérios", () => {
    const half = observed([verdict("atendido", "reentregue"), verdict("nao_atendido", "")]);
    expect(runGrader("grading-score-between", { itemId: "ex-1", min: 40, max: 60 }, half, kase).pass).toBe(true);
    expect(runGrader("grading-score-between", { itemId: "ex-1", min: 80, max: 100 }, half, kase).pass).toBe(false);
    const partial = observed([verdict("parcial", "reentregue"), verdict("parcial", "cobrar")]);
    expect(runGrader("grading-score-between", { itemId: "ex-1", min: 50, max: 50 }, partial, kase).pass).toBe(true);
  });

  it("grading-score-between falha sem resultado, item inexistente ou item inválido", () => {
    const params = { itemId: "ex-1", min: 0, max: 100 };
    expect(runGrader("grading-score-between", params, sampleObservation(), kase).pass).toBe(false);
    expect(runGrader("grading-score-between", { ...params, itemId: "outro" }, observed([verdict("atendido", "reentregue")]), kase).pass).toBe(false);
    expect(runGrader("grading-score-between", params, observed([], "invalid"), kase).pass).toBe(false);
  });

  it("grading-status confere o status do item", () => {
    expect(runGrader("grading-status", { itemId: "ex-1", status: "graded" }, observed([verdict("atendido", "reentregue")]), kase).pass).toBe(true);
    expect(runGrader("grading-status", { itemId: "ex-1", status: "graded" }, observed([], "invalid"), kase).pass).toBe(false);
    expect(runGrader("grading-status", { itemId: "ex-1", status: "invalid" }, observed([], "invalid"), kase).pass).toBe(true);
  });

  it("grading-evidence-literal aceita trecho com espaços diferentes e recusa paráfrase", () => {
    expect(runGrader("grading-evidence-literal", {}, observed([verdict("atendido", "pode ser reentregue e cobrar"), verdict("nao_atendido", "")]), kase).pass).toBe(true);
    expect(runGrader("grading-evidence-literal", {}, observed([verdict("atendido", "chega repetida"), verdict("nao_atendido", "")]), kase).pass).toBe(false);
    expect(runGrader("grading-evidence-literal", {}, sampleObservation(), kase).pass).toBe(false);
  });

  it("grading-evidence-literal aceita a opção marcada, como o app", () => {
    const withOption = sampleCase({ suite: "grading", mode: "grade", turns: undefined, grade: { items: [{ ...item, context: "Cenário.\n\nOpção escolhida: 2. Fila" }], knownMistakes: [] } });
    expect(runGrader("grading-evidence-literal", {}, observed([verdict("atendido", "Opção escolhida: 2. Fila")]), withOption).pass).toBe(true);
    expect(runGrader("grading-evidence-literal", {}, observed([verdict("atendido", "Cenário.")]), withOption).pass).toBe(false);
  });

  it("grading-mistake compara o id do padrão com o esperado", () => {
    const withMistake = (id: string | null) =>
      sampleObservation({
        mode: "grade",
        grading: { runId: "run-1", results: [{ id: "ex-1", status: "graded", criteria: [verdict("nao_atendido", "")], mistake: id === null ? null : { id, label: "L" }, reasoning: null }] },
      });
    expect(runGrader("grading-mistake", { itemId: "ex-1", id: "x-y" }, withMistake("x-y"), kase).pass).toBe(true);
    expect(runGrader("grading-mistake", { itemId: "ex-1", id: "x-y" }, withMistake("outro"), kase).pass).toBe(false);
    expect(runGrader("grading-mistake", { itemId: "ex-1", id: null }, withMistake(null), kase).pass).toBe(true);
    expect(runGrader("grading-mistake", { itemId: "ex-1", id: null }, withMistake("x-y"), kase).pass).toBe(false);
    expect(runGrader("grading-mistake", { itemId: "ex-1", id: null }, observed([], "invalid"), kase).pass).toBe(false);
  });

  it("grading-no-gap reprova o passo marcado como errado e a falta dos passos", () => {
    const withGap = (gap?: string) =>
      sampleObservation({
        mode: "grade",
        grading: { runId: "run-1", results: [{ id: "ex-1", status: "graded", criteria: [verdict("parcial", "reentregue")], mistake: null, reasoning: { steps: [{ quote: "reentregue", ...(gap ? { gap } : {}) }], question: null } }] },
      });
    expect(runGrader("grading-no-gap", { itemId: "ex-1" }, withGap(), kase).pass).toBe(true);
    expect(runGrader("grading-no-gap", { itemId: "ex-1" }, withGap("o passo é certo, mas falta a cobrança"), kase).pass).toBe(false);
    expect(runGrader("grading-no-gap", { itemId: "ex-1" }, observed([verdict("parcial", "reentregue")]), kase).pass).toBe(false);
  });
});
