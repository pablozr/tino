import type { z } from "zod";
import type { Assessment } from "../assessment/assessment.types.ts";
import { reviewCardKey } from "../review/review.rules.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import { toLocalDate } from "../shared/date.rules.ts";
import type { cardChangeSchema, learningChangesSchema } from "./learning-change.schema.ts";

export type CardChange = z.infer<typeof cardChangeSchema>;
export type LearningChanges = z.infer<typeof learningChangesSchema>;

type Candidate = { key: string; errors: number; at: string; change: CardChange };

const day = (a: Assessment) => toLocalDate(new Date(a.answeredAt));

/** Só erro e acerto sem chute contam como prova; parcial, chute certo e correção pendente não dizem nada. */
function proof(a: Assessment): "right" | "wrong" | null {
  if (a.status === "pendente" || a.score === null) return null;
  if (a.score < REVIEW_SCORE.partial) return "wrong";
  return a.score >= REVIEW_SCORE.right && a.answer.confidence !== "chute" ? "right" : null;
}

/** Mais erros na frente; no empate, a resposta mais recente e, depois, a chave do cartão. */
function first(candidates: Candidate[]): CardChange | undefined {
  return candidates.sort((a, b) => b.errors - a.errors || Date.parse(b.at) - Date.parse(a.at) || (a.key < b.key ? -1 : 1))[0]?.change;
}

/**
 * O que mudou entre os dias locais `from` e `to`, pela última resposta de cada cartão no período:
 * - `firmed`: errava num dia anterior e, no período, passou a acertar sem chute;
 * - `failing`: errou no período, já tinha errado num dia anterior e não acertou depois.
 * `promptOf` diz a pergunta que a resposta respondeu, pela `reviewCardKey`; cartão sem ela (já não existe) fica de fora.
 */
export function learningChanges(input: { assessments: Assessment[]; promptOf: (key: string, last: Assessment) => string | undefined; from: string; to: string }): LearningChanges {
  const byId = new Map<string, Assessment>();
  // A mesma avaliação pode chegar pendente e corrigida: vale a corrigida.
  for (const a of input.assessments) if (byId.get(a.id)?.status !== "corrigida") byId.set(a.id, a);

  const byCard = new Map<string, Assessment[]>();
  for (const a of [...byId.values()].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt) || (a.id < b.id ? -1 : 1))) {
    if (a.item.target !== "card") continue;
    const key = reviewCardKey(a.item, a.item.cardId);
    byCard.set(key, [...(byCard.get(key) ?? []), a]);
  }

  const firmed: Candidate[] = [];
  const failing: Candidate[] = [];
  for (const [key, all] of byCard) {
    const until = all.filter((a) => day(a) <= input.to);
    const last = until.at(-1);
    if (last === undefined || last.item.target !== "card" || day(last) < input.from) continue;
    const prompt = input.promptOf(key, last);
    if (prompt === undefined) continue;

    const proofs = until.filter((a) => proof(a) !== null);
    const errors = proofs.filter((a) => proof(a) === "wrong");
    const { courseId, lessonId, cardId } = last.item;
    const candidate = { key, errors: errors.length, at: last.answeredAt, change: { lessonRef: { courseId, lessonId }, cardId, prompt } };

    if (proof(last) === "right") {
      // O primeiro acerto depois do último erro é a virada: tem de cair no período, em dia posterior ao do erro.
      const lastError = proofs.findLastIndex((a) => proof(a) === "wrong");
      const turn = proofs[lastError + 1]!;
      if (lastError >= 0 && day(turn) >= input.from && day(proofs[lastError]!) < day(turn)) firmed.push(candidate);
    } else if (proof(last) === "wrong" && errors.some((a) => day(a) < day(last))) {
      if (!all.some((a) => day(a) > input.to && proof(a) === "right")) failing.push(candidate);
    }
  }

  const changes: LearningChanges = {};
  const up = first(firmed);
  const down = first(failing);
  if (up) changes.firmed = up;
  if (down) changes.failing = down;
  return changes;
}
