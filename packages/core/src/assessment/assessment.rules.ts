import { lessonRefKey, revealRubric } from "../lesson/lesson.rules.ts";
import type { Card, CardQuestion, Lesson, LessonRef } from "../lesson/lesson.types.ts";
import type { Result } from "../shared/result.types.ts";
import { mistakePatternSchema } from "../mistake/mistake.schema.ts";
import type { MistakePattern } from "../mistake/mistake.types.ts";
import { reasoningSchema, VERDICT_WEIGHT } from "./assessment.schema.ts";
import type { Answer, Assessment, AssessmentItemRef, CriterionResult, GradeItem, GraderOutput, OptionCheck, Reasoning } from "./assessment.types.ts";

export function assessmentId(item: AssessmentItemRef, answeredAt: string): string {
  const cardId = item.target === "card" ? item.cardId : "exercise";
  return `${lessonRefKey(item)}#${cardId}@${answeredAt}`;
}

/** A avaliação mais recente de um cartão numa lista (a de um dia), ou `undefined` se ele não foi respondido. */
export function lastCardAssessment(assessments: Assessment[], ref: LessonRef, cardId: string): Assessment | undefined {
  return assessments.findLast((a) => a.item.target === "card" && a.item.courseId === ref.courseId && a.item.lessonId === ref.lessonId && a.item.cardId === cardId);
}

/** A pergunta da próxima revisão: a original na primeira vez e, depois, a forma que a última resposta não usou. */
export function nextCardQuestion(card: Card, last: Assessment | undefined): CardQuestion {
  return last !== undefined && last.variant === undefined && card.variant !== undefined ? card.variant : card;
}

/** A avaliação do exercício da aula: a primeira da lista, a mesma que o envio devolve. */
export function exerciseAssessment(assessments: Assessment[], ref: LessonRef): Assessment | undefined {
  return assessments.find((a) => a.item.target === "exercise" && a.item.courseId === ref.courseId && a.item.lessonId === ref.lessonId);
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

const CHOSEN_OPTION = "Opção escolhida: ";

/** O que vai ao corretor de um exercício: enunciado, contexto com a opção escolhida (com o número, que a régua cita), critérios da régua e a resposta, nada além. */
export function exerciseGradeItem(lesson: Lesson, assessment: Pick<Assessment, "id" | "answer">): GradeItem {
  const { prompt, options, context: exerciseContext } = lesson.exercise;
  const { option, text } = assessment.answer;
  const chosen = option === undefined || options === undefined ? undefined : `${CHOSEN_OPTION}${option}. ${options[option - 1]}`;
  const context = [exerciseContext, chosen].filter((part) => part !== undefined).join("\n\n");
  return { id: assessment.id, prompt, ...(context === "" ? {} : { context }), criteria: revealRubric(lesson).criteria, answer: text, withReasoning: true };
}

export function normalizeSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Onde a evidência pode estar: no texto do aluno ou na opção que ele marcou, que também é resposta dele. */
export function citesAnswer(item: Pick<GradeItem, "answer" | "context">, evidence: string): boolean {
  const quote = normalizeSpaces(evidence);
  const start = item.context?.lastIndexOf(CHOSEN_OPTION) ?? -1;
  const chosen = start === -1 ? "" : normalizeSpaces(item.context?.slice(start) ?? "");
  return normalizeSpaces(item.answer).includes(quote) || chosen.includes(quote);
}

/** O raciocínio do item, ou `null` quando não foi pedido, é inválido ou cita algo que não está na resposta; nunca gera problema. */
function validReasoning(item: GradeItem, output: GraderOutput["items"][number]): Reasoning | null {
  if (item.withReasoning !== true) return null;
  const parsed = reasoningSchema.safeParse(output.reasoning);
  if (!parsed.success) return null;
  const answer = normalizeSpaces(item.answer);
  if (!parsed.data.steps.every((step) => answer.includes(normalizeSpaces(step.quote)))) return null;
  if (output.criteria.every((c) => c.verdict === "atendido")) {
    return { steps: parsed.data.steps.map(({ quote }) => ({ quote })), question: null };
  }
  return parsed.data;
}

export function validateGradedItem(
  item: GradeItem,
  output: GraderOutput["items"][number],
): Result<{ criteria: CriterionResult[]; mistake: MistakePattern | null; reasoning: Reasoning | null }, string[]> {
  const problems: string[] = [];
  if (output.criteria.length !== item.criteria.length) {
    problems.push(`${item.id}: esperados ${item.criteria.length} critérios, recebidos ${output.criteria.length}`);
  }
  output.criteria.forEach((result, i) => {
    const expected = item.criteria[i];
    // o pedido numera os critérios e o modelo às vezes copia o número junto
    const criterion = normalizeSpaces(result.criterion);
    if (expected !== undefined && criterion !== normalizeSpaces(expected) && criterion !== `${i + 1}. ${normalizeSpaces(expected)}`) {
      problems.push(`${item.id}: o critério ${i + 1} deve ser exatamente "${expected}"`);
    }
    const evidence = normalizeSpaces(result.evidence);
    if (evidence !== "" && !citesAnswer(item, evidence)) {
      problems.push(`${item.id}: a evidência do critério ${i + 1} não é um trecho literal da resposta`);
    }
  });
  if (problems.length > 0) return { ok: false, error: problems };
  const mistake = mistakePatternSchema.safeParse(output.mistake);
  return { ok: true, value: { criteria: output.criteria.map((result, i) => ({ ...result, criterion: item.criteria[i] ?? result.criterion })), mistake: mistake.success ? mistake.data : null, reasoning: validReasoning(item, output) } };
}
