import type { Assessment } from "../assessment/assessment.types.ts";
import { lessonCards, lessonRefKey } from "../lesson/lesson.rules.ts";
import { DELAYED_RECALL_DAYS, daysBetweenReviews, parseReviewCardKey } from "../review/review.rules.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import type { ReviewCard } from "../review/review.types.ts";
import { toLocalDate } from "../shared/date.rules.ts";
import type { EvidenceAnswer, EvidenceReason, EvidenceState, LessonEvidence, LessonEvidenceInput } from "./evidence.types.ts";

/** Dias diferentes com acerto e acertos depois de um intervalo que a prova exige: escolhas nossas, não ciência exata. */
const DAYS_NEEDED = 2;
const SPACED_NEEDED = 1;

/** Uma vez em que o aluno viu a pergunta; `answer` é `null` na nota do exercício copiada para o cartão. */
type Contact = { at: string; answer: Pick<EvidenceAnswer, "result" | "confidence"> | null };
type DatedAnswer = Omit<EvidenceAnswer, "counted" | "reason"> & { trusted: boolean; order: number };

function fromAssessment(a: Assessment): Contact {
  const result = a.status === "pendente" || a.score === null ? "pending" : a.score >= REVIEW_SCORE.right ? "right" : a.score >= REVIEW_SCORE.partial ? "partial" : "wrong";
  return { at: a.answeredAt, answer: { result, confidence: a.answer.confidence ?? null } };
}

/** Sem a avaliação guardada sobra a nota do histórico; 2 é parcial ou chute certo, e nenhum dos dois conta. */
function fromLog({ at, rating, assessmentId }: ReviewCard["log"][number]): Contact {
  if (assessmentId === null) return { at, answer: null };
  return { at, answer: { result: rating >= 3 ? "right" : rating === 2 ? "partial" : "wrong", confidence: null } };
}

/** O histórico do cartão na ordem gravada, com a data e a nota das avaliações; a avaliação que falta nele entra pela data. */
function cardContacts(log: ReviewCard["log"], assessments: Assessment[]): Contact[] {
  const left = new Map(assessments.map((a) => [a.id, a]));
  const contacts = log.map((entry) => {
    const found = entry.assessmentId === null ? undefined : left.get(entry.assessmentId);
    if (found === undefined) return fromLog(entry);
    left.delete(found.id);
    return fromAssessment(found);
  });
  for (const a of left.values()) {
    const next = contacts.findIndex((c) => Date.parse(c.at) > Date.parse(a.answeredAt));
    contacts.splice(next === -1 ? contacts.length : next, 0, fromAssessment(a));
  }
  return contacts;
}

/**
 * Respostas de uma pergunta com o intervalo e a posição no tempo. A ordem gravada manda: a data no futuro ou fora dessa ordem
 * (relógio que voltou) não é confiável, não dá intervalo à resposta seguinte e nunca põe um erro antes do que já estava gravado.
 */
function dateAnswers(contacts: Contact[], cardId: string | null, now: number): DatedAnswer[] {
  const times = contacts.map((c) => Date.parse(c.at));
  const trusted = times.map((time, i) => time <= now && !times.some((other, j) => other <= now && (j < i ? other > time : other < time)));
  let order = -Infinity;
  return contacts.flatMap(({ at, answer }, i) => {
    const time = times[i]!;
    order = Math.max(order, time <= now ? time : (times.slice(i + 1).find((later) => later <= now) ?? now));
    if (answer === null) return [];
    const previous = contacts[i - 1];
    const daysSincePrevious = previous !== undefined && trusted[i - 1] && trusted[i] ? daysBetweenReviews(previous.at, at) : null;
    return [{ at, source: cardId === null ? ("exercise" as const) : ("card" as const), cardId, ...answer, daysSincePrevious, trusted: trusted[i]!, order }];
  });
}

/**
 * O que o aluno provou saber de uma aula. Provado: depois do último erro, acertos em 2 dias locais diferentes, pelo menos um
 * deles 7 dias ou mais depois do contato anterior com o mesmo cartão. Parcial e chute não contam, e cartão vencido tira do provado.
 */
export function lessonEvidence({ ref, lesson, assessments, reviewState, now }: LessonEvidenceInput): LessonEvidence {
  const lessonKey = lessonRefKey(ref);
  const currentIds = new Set(lesson === null ? [] : lessonCards(lesson).map((card) => card.id));
  const stored = new Map(
    Object.entries(reviewState.cards).flatMap(([key, card]) => {
      const parsed = parseReviewCardKey(key);
      return lessonRefKey(parsed) === lessonKey ? [[parsed.cardId, card] as const] : [];
    }),
  );

  const byQuestion = new Map<string | null, Assessment[]>([...stored.keys()].map((cardId) => [cardId, []]));
  for (const a of assessments) {
    if (lessonRefKey(a.item) !== lessonKey) continue;
    const cardId = a.item.target === "card" ? a.item.cardId : null;
    byQuestion.set(cardId, [...(byQuestion.get(cardId) ?? []), a]);
  }
  const dated = [...byQuestion]
    .flatMap(([cardId, list]) => dateAnswers(cardContacts(cardId === null ? [] : (stored.get(cardId)?.log ?? []), list), cardId, now.getTime()))
    .sort((a, b) => a.order - b.order);

  const lastError = dated.findLastIndex((a) => a.result === "wrong");
  const days = new Set<string>();
  let spaced = 0;
  const answers = dated.map(({ trusted, order: _order, ...answer }, i): EvidenceAnswer => {
    const delayed = answer.daysSincePrevious !== null && answer.daysSincePrevious >= DELAYED_RECALL_DAYS;
    const day = toLocalDate(new Date(answer.at));
    let reason: EvidenceReason | null = null;
    if (answer.result !== "right") reason = answer.result;
    else if (answer.confidence === "chute") reason = "guess";
    else if (!trusted) reason = "clock";
    else if (answer.cardId !== null && !currentIds.has(answer.cardId)) reason = "card_removed";
    else if (i < lastError) reason = "before_last_error";
    else if (days.has(day) && !delayed) reason = "same_day";
    if (reason === null) {
      days.add(day);
      if (delayed) spaced++;
    }
    return { ...answer, counted: reason === null, reason };
  });

  const current = [...stored].filter(([cardId]) => currentIds.has(cardId)).map(([, card]) => card);
  const open = current.filter((card) => card.pendingAssessmentId === null);
  const overdue = (card: ReviewCard) => Date.parse(card.fsrs.due) <= now.getTime();
  const nextDue = open.map((card) => card.fsrs.due).sort((a, b) => Date.parse(a) - Date.parse(b))[0];

  const missingDays = Math.max(0, DAYS_NEEDED - days.size);
  const missingSpaced = Math.max(0, SPACED_NEEDED - spaced);
  let state: EvidenceState = "proven";
  if (answers.length === 0) state = "none";
  else if (answers.findLast((a) => a.result !== "pending")?.result === "wrong") state = "wrong_last";
  else if (missingDays > 0 || missingSpaced > 0) state = "incomplete";
  else if (current.some(overdue)) state = "review_due";

  return {
    state,
    proof: {
      days: { have: days.size, need: DAYS_NEEDED, missing: missingDays },
      spaced: { have: spaced, need: SPACED_NEEDED, missing: missingSpaced, minDays: DELAYED_RECALL_DAYS },
    },
    cards: { total: currentIds.size, due: open.filter(overdue).length, waiting: current.length - open.length, nextReviewAt: nextDue ?? null },
    answers,
  };
}
