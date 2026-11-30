import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Result } from "../shared/result.types.ts";
import type { Answer, AssessmentItemRef, CriterionResult, GradeItem, GraderOutput, OptionCheck } from "./assessment.types.ts";

const VERDICT_WEIGHT = { atendido: 1, parcial: 0.5, nao_atendido: 0 } as const;

export function assessmentId(item: AssessmentItemRef, answeredAt: string): string {
  const cardId = item.target === "card" ? item.cardId : "exercise";
  return `${lessonRefKey(item)}#${cardId}@${answeredAt}`;
}

export function isBlankAnswer(answer: Answer): boolean {
  return answer.option === undefined && answer.text.trim() === "";
}

export function checkOption(chosen: number, expected: number): OptionCheck {
  return { chosen, expected, correct: chosen === expected };
}

export function scoreFromCriteria(results: CriterionResult[]): number {
  const total = results.reduce((sum, r) => sum + VERDICT_WEIGHT[r.verdict], 0);
  return Math.round((total / results.length) * 100);
}

export function combineScore(optionCorrect: boolean | null, criteriaScore: number | null): number {
  if (optionCorrect !== null && criteriaScore !== null) return Math.round(((optionCorrect ? 100 : 0) + criteriaScore) / 2);
  if (optionCorrect !== null) return optionCorrect ? 100 : 0;
  return criteriaScore ?? 0;
}

export function normalizeSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function validateGradedItem(item: GradeItem, output: GraderOutput["items"][number]): Result<CriterionResult[], string[]> {
  const problems: string[] = [];
  if (output.criteria.length !== item.criteria.length) {
    problems.push(`${item.id}: esperados ${item.criteria.length} critérios, recebidos ${output.criteria.length}`);
  }
  const answer = normalizeSpaces(item.answer);
  output.criteria.forEach((result, i) => {
    const expected = item.criteria[i];
    if (expected !== undefined && normalizeSpaces(result.criterion) !== normalizeSpaces(expected)) {
      problems.push(`${item.id}: o critério ${i + 1} deve ser exatamente "${expected}"`);
    }
    const evidence = normalizeSpaces(result.evidence);
    if (evidence !== "" && !answer.includes(evidence)) {
      problems.push(`${item.id}: a evidência do critério ${i + 1} não é um trecho literal da resposta`);
    }
  });
  return problems.length > 0 ? { ok: false, error: problems } : { ok: true, value: output.criteria };
}
