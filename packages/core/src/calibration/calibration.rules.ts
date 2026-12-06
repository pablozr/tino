import type { Assessment } from "../assessment/assessment.types.ts";
import { toLocalDate } from "../shared/date.rules.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import type { Calibration, Confidence } from "./calibration.types.ts";

/** Janela em dias da calibração e teto da lista "tinha certeza e errou". */
export const CALIBRATION = { windowDays: 60, limit: 5 } as const;

const LEVELS: Confidence[] = ["certeza", "acho", "chute"];

/**
 * Acertos por nível de certeza e conceitos em que o aluno tinha certeza e errou, nas avaliações corrigidas desde `since`.
 * Acerto é nota a partir de `REVIEW_SCORE.right` e erro é nota abaixo de `REVIEW_SCORE.partial`; o erro com certeza conta
 * igual para todos os conceitos da aula, e aula sem `concepts` entra pelo título.
 * Avaliação sem certeza, pendente, anterior a `since` ou de aula que não está em `lessons` fica de fora.
 */
export function confidenceCalibration(
  assessments: Assessment[],
  lessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>,
  since: string,
): Calibration {
  const counts = new Map<Confidence, { graded: number; right: number }>(LEVELS.map((c) => [c, { graded: 0, right: 0 }]));
  const wrong = new Map<string, number>();
  for (const a of assessments) {
    const confidence = a.answer.confidence;
    if (a.status !== "corrigida" || a.score === null || confidence === undefined) continue;
    if (toLocalDate(new Date(a.answeredAt)) < since) continue;
    const lesson = lessons.get(lessonRefKey(a.item));
    if (lesson === undefined) continue;
    const level = counts.get(confidence)!;
    level.graded += 1;
    if (a.score >= REVIEW_SCORE.right) level.right += 1;
    if (confidence === "certeza" && a.score < REVIEW_SCORE.partial) {
      for (const concept of lesson.concepts ?? [lesson.title]) wrong.set(concept, (wrong.get(concept) ?? 0) + 1);
    }
  }

  return {
    levels: LEVELS.map((confidence) => ({ confidence, ...counts.get(confidence)! })),
    overconfident: [...wrong]
      .map(([concept, count]) => ({ concept, count }))
      .sort((a, b) => b.count - a.count || a.concept.localeCompare(b.concept))
      .slice(0, CALIBRATION.limit),
  };
}
