import type { LanguagePreference } from "@tino/core";
import { applyAssessment, assessmentId, assessmentMistake, checkOption, combineScore, isBlankAnswer, lastCardAssessment, lessonCards, reviewCardKey, setItemStatus } from "@tino/core";
import type { AnswerCardRequest, AnswerCardResponse, ReviewItem, TodaySession, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";

/**
 * Responde um cartão de revisão da sessão de hoje. Seleção e resposta vazia são corrigidas pelo core e já reagendam o cartão;
 * texto fica pendente, fora da fila, até o lote do corretor. Idempotente: reenviar devolve a avaliação gravada.
 * Quando não sobra cartão por responder, dispara o lote em segundo plano sem bloquear a resposta.
 */
export async function answerCard(
  deps: { vault: VaultPort; now: () => Date; gradePending: () => Promise<void>; log: (message: string) => void; language?: LanguagePreference },
  body: AnswerCardRequest,
): Promise<AnswerCardResponse> {
  const { vault, now } = deps;
  const language = await currentLanguage(deps.language);
  const t = serverMessages[language];
  const ref = { courseId: body.courseId, lessonId: body.lessonId };
  const found = await vault.readLesson(ref);
  if (!found.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
  const card = lessonCards(found.value).find((c) => c.id === body.cardId);

  const session = await vault.readToday();
  const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  const sessionCard = item?.cards.find((c) => c.id === body.cardId);
  if (session === null || item === undefined || sessionCard === undefined || card === undefined) {
    throw new HttpError(409, "conflict", t.cardNotInTodayReview);
  }

  // Desde o dia da sessão: a resposta dada depois da meia-noite fica no arquivo do dia seguinte.
  const existing = lastCardAssessment(await vault.listAssessments({ from: session.date }), ref, card.id);
  if (sessionCard.status === "answered") {
    if (existing === undefined) throw new HttpError(409, "conflict", t.cardAnsweredNoAssessment);
    return { assessment: existing, rubric: card.rubric };
  }

  const state = await vault.readReviewState();
  const key = reviewCardKey(ref, card.id);
  const reviewCard = state.cards[key];
  if (reviewCard === undefined) throw new HttpError(409, "conflict", t.cardNotInReviewState);

  // Avaliação gravada com o cartão ainda por responder: um envio anterior parou no meio. Vale ela, e só se completa o resto.
  let assessment = existing;
  if (assessment === undefined) {
    if (body.option !== undefined && (card.options === undefined || body.option > card.options.length)) {
      throw new HttpError(400, "invalid_input", t.cardOptionOutOfRange);
    }
    const answer = { ...(card.kind === "selecao" ? { ...(body.option === undefined ? {} : { option: body.option }), text: "" } : { text: body.text.trim() }), confidence: body.confidence };
    const answeredAt = now().toISOString();
    const target = { target: "card" as const, ...ref, cardId: card.id };
    const optionCheck = answer.option !== undefined && card.rubric.expectedOption !== undefined ? checkOption(answer.option, card.rubric.expectedOption) : null;
    assessment = {
      id: assessmentId(target, answeredAt),
      item: target,
      answer,
      answeredAt,
      elapsedMs: body.elapsedMs,
      status: "pendente",
      score: null,
      option: optionCheck,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    };
    if (card.kind === "selecao" || isBlankAnswer(answer)) {
      const score = combineScore(optionCheck?.correct ?? null, null);
      const mistake = assessmentMistake({ misconceptions: card.rubric.misconceptions, chosen: answer.option, graded: null, score });
      assessment = { ...assessment, status: "corrigida", score, mistake, gradedBy: { by: "core" }, gradedAt: answeredAt };
    }
    await vault.saveAssessment(assessment);
  }

  const gradedAt = new Date(assessment.gradedAt ?? assessment.answeredAt);
  const nextCard = assessment.status === "corrigida" ? applyAssessment(reviewCard, assessment, gradedAt) : { ...reviewCard, pendingAssessmentId: assessment.id };
  await vault.writeReviewState({ ...state, cards: { ...state.cards, [key]: nextCard } });
  if (assessment.status === "corrigida") await refreshProfileAssessments(vault, now());

  const cards = item.cards.map((c) => (c.id === card.id ? { ...c, status: "answered" as const } : c));
  let updated: TodaySession = { ...session, items: session.items.map((i) => (i.id === item.id ? { ...item, cards } : i)) };
  if (cards.every((c) => c.status === "answered")) {
    const done = setItemStatus(updated, item.id, "done");
    if (done.ok) updated = done.value;
  }
  await vault.writeToday(updated);

  const unanswered = updated.items.some((i) => i.kind === "review" && i.cards.some((c) => c.status === "pending"));
  if (!unanswered) deps.gradePending().catch((err: unknown) => deps.log(`gradePending falhou: ${err instanceof Error ? err.message : String(err)}`));
  return { assessment, rubric: card.rubric };
}
