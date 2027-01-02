import type { Lesson } from "../lesson/lesson.types.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import type { AssessmentMistake, MistakePattern, Misconception } from "./mistake.types.ts";

/** Erro recorrente: o mesmo padrão 2 ou mais vezes nos últimos 60 dias; a tela e o orientador mostram os 5 mais frequentes. */
export const RECURRING_MISTAKES = { windowDays: 60, limit: 5, minCount: 2 } as const;

/** Padrões de erro declarados nas réguas das aulas (exercício e cartões, com os casos novos), sem repetir ids, ordenados por id. */
export function declaredMistakes(lessons: readonly Lesson[]): MistakePattern[] {
  const byId = new Map<string, MistakePattern>();
  for (const lesson of lessons) {
    const rubrics = [lesson.exercise.rubric, ...(lesson.cards ?? []).flatMap((card) => (card.variant ? [card.rubric, card.variant.rubric] : [card.rubric]))];
    for (const rubric of rubrics) {
      for (const { id, label } of rubric.misconceptions ?? []) {
        if (!byId.has(id)) byId.set(id, { id, label });
      }
    }
  }
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** O padrão da opção escolhida vence o do corretor; o do corretor só conta com nota abaixo de "certo". */
export function assessmentMistake(input: {
  misconceptions: Misconception[] | undefined;
  chosen: number | undefined;
  graded: MistakePattern | null;
  score: number | null;
}): AssessmentMistake | null {
  const picked = input.misconceptions?.find((m) => m.option === input.chosen);
  if (picked) return { id: picked.id, label: picked.label, source: "opcao" };
  if (input.graded !== null && input.score !== null && input.score < REVIEW_SCORE.right) {
    return { ...input.graded, source: "corretor" };
  }
  return null;
}
