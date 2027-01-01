import type { LanguagePreference } from "@tino/core";
import { addDays, applyAssessment, assessmentId, assessmentMistake, checkOption, combineScore, isBlankAnswer, lastCardAssessment, lessonCards, reviewCardKey, setItemStatus, toLocalDate } from "@tino/core";
import type { AnswerCardRequest, AnswerCardResponse, Assessment, ReviewItem, TodaySession, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { answerable, openReviewLessons, readLessonCards } from "./read-lesson-cards.ts";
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

  // Desde a véspera: a sessão do dia pode ter sido montada entre um envio que falhou e o reenvio.
  const latest = lastCardAssessment(await vault.listAssessments({ from: addDays(session.date, -1) }), ref, card.id);
  if (sessionCard.status === "answered") {
    if (latest === undefined) throw new HttpError(409, "conflict", t.cardAnsweredNoAssessment);
    return { assessment: latest, rubric: card.rubric };
  }

  const state = await vault.readReviewState();
  const key = reviewCardKey(ref, card.id);
  const reviewCard = state.cards[key];
  if (reviewCard === undefined) throw new HttpError(409, "conflict", t.cardNotInReviewState);

  const answer = { ...(card.kind === "selecao" ? { ...(body.option === undefined ? {} : { option: body.option }), text: "" } : { text: body.text.trim() }), confidence: body.confidence };

  // Avaliação gravada com o cartão ainda por responder: um envio anterior parou no meio. Vale ela, e só se completa o resto.
  // A da véspera só é reenvio se a resposta é a mesma e o cartão ficou por responder na sessão de ontem.
  const isResend = async (a: Assessment) => {
    if (toLocalDate(new Date(a.answeredAt)) >= session.date) return true;
    if (a.answer.option !== answer.option || a.answer.text !== answer.text) return false;
    const earlier = (await vault.listSessions(addDays(session.date, -1))).filter((s) => s.date < session.date);
    return earlier.some((s) => s.items.some((i) =>
      i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId
      && i.cards.some((c) => c.id === card.id && c.status === "pending")));
  };
  let assessment = latest !== undefined && (await isResend(latest)) ? latest : undefined;
  if (assessment === undefined) {
    if (body.option !== undefined && (card.options === undefined || body.option > card.options.length)) {
      throw new HttpError(400, "invalid_input", t.cardOptionOutOfRange);
    }
    if (card.kind === "selecao" && body.option === undefined) throw new HttpError(400, "invalid_input", t.cardOptionMissing);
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

  const live = answerable(updated, await readLessonCards(vault, openReviewLessons(updated)));
  const unanswered = live.items.some((i) => i.kind === "review" && i.cards.some((c) => c.status === "pending"));
  if (!unanswered) deps.gradePending().catch((err: unknown) => deps.log(`gradePending falhou: ${err instanceof Error ? err.message : String(err)}`));
  return { assessment, rubric: card.rubric };
}
