import type { LanguagePreference } from "@tino/core";
import { addDays, lastCardAssessment, learningChanges, lessonCards, lessonRefKey, optionOrder, reviewCardKey, toLocalDate } from "@tino/core";
import type { LessonRef, ReviewAssessmentsResponse, ReviewItem, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/**
 * A última avaliação de cada cartão de uma revisão da sessão de hoje, sem os não respondidos, e a ordem das opções no dia.
 * Vão junto o que mudou desde os dias anteriores e a régua dos já respondidos.
 */
export async function reviewAssessments(deps: { vault: VaultPort; language?: LanguagePreference }, ref: LessonRef): Promise<ReviewAssessmentsResponse> {
  const t = await serverMessagesFor(deps.language);
  const session = await deps.vault.readToday();
  const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  if (session === null || item === undefined) throw new HttpError(404, "not_found", t.reviewNotInTodaySession);
  // Um cartão respondido pode valer a avaliação da véspera, quando o envio falhou antes da virada do dia (ver answerCard).
  const [recent, all, lesson] = await Promise.all([deps.vault.listAssessments({ from: addDays(session.date, -1) }), deps.vault.listAssessments(), deps.vault.readLesson(ref)]);
  const assessments = item.cards.flatMap((card) => {
    const last = lastCardAssessment(recent, ref, card.id);
    if (last === undefined) return [];
    return card.status === "answered" || toLocalDate(new Date(last.answeredAt)) >= session.date ? [last] : [];
  });
  // Sem a régua (aula ilegível ou cartão que saiu dela) não dá para saber se ela cita a ordem: fica a original.
  const rubrics = new Map(lesson.ok ? lessonCards(lesson.value).map((card) => [card.id, card.rubric]) : []);
  const optionOrders: Record<string, number[]> = {};
  for (const { id, prompt, options } of item.cards) {
    const rubric = rubrics.get(id);
    // A data entra na semente: a ordem vale o dia todo e muda na revisão seguinte.
    if (options && rubric) optionOrders[id] = optionOrder({ prompt, options, rubric }, `${session.date}/${lessonRefKey(ref)}#${id}`);
  }
  // Até o dia seguinte: a sessão pode atravessar a meia-noite.
  const prompts = new Map(item.cards.map((card) => [reviewCardKey(ref, card.id), card.prompt]));
  const changes = learningChanges({ assessments: all, prompts, from: session.date, to: addDays(session.date, 1) });
  // Só dos respondidos: antes da resposta a régua não sai do servidor.
  const answered = item.cards.flatMap((card) => {
    const rubric = card.status === "answered" ? rubrics.get(card.id) : undefined;
    return rubric ? [[card.id, rubric] as const] : [];
  });
  return { assessments, optionOrders, changes, rubrics: Object.fromEntries(answered) };
}
