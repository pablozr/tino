import type { LanguagePreference } from "@tino/core";
import { lastCardAssessment, lessonCards, lessonRefKey, optionOrder } from "@tino/core";
import type { LessonRef, ReviewAssessmentsResponse, ReviewItem, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/** A última avaliação de hoje de cada cartão de uma revisão da sessão de hoje, sem os não respondidos, e a ordem das opções no dia. */
export async function reviewAssessments(deps: { vault: VaultPort; language?: LanguagePreference }, ref: LessonRef): Promise<ReviewAssessmentsResponse> {
  const t = await serverMessagesFor(deps.language);
  const session = await deps.vault.readToday();
  const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  if (session === null || item === undefined) throw new HttpError(404, "not_found", t.reviewNotInTodaySession);
  const [day, lesson] = await Promise.all([deps.vault.listAssessments({ from: session.date, to: session.date }), deps.vault.readLesson(ref)]);
  const assessments = item.cards.flatMap((card) => {
    const last = lastCardAssessment(day, ref, card.id);
    return last === undefined ? [] : [last];
  });
  // Sem a régua (aula ilegível ou cartão que saiu dela) não dá para saber se ela cita a ordem: fica a original.
  const rubrics = new Map(lesson.ok ? lessonCards(lesson.value).map((card) => [card.id, card.rubric]) : []);
  const optionOrders: Record<string, number[]> = {};
  for (const { id, prompt, options } of item.cards) {
    const rubric = rubrics.get(id);
    // A data entra na semente: a ordem vale o dia todo e muda na revisão seguinte.
    if (options && rubric) optionOrders[id] = optionOrder({ prompt, options, rubric }, `${session.date}/${lessonRefKey(ref)}#${id}`);
  }
  return { assessments, optionOrders };
}
