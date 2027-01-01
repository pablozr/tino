import type { LanguagePreference } from "@tino/core";
import { addDays, lastCardAssessment, toLocalDate } from "@tino/core";
import type { LessonRef, ReviewAssessmentsResponse, ReviewItem, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/** A última avaliação de cada cartão de uma revisão da sessão de hoje; cartões ainda não respondidos ficam de fora. */
export async function reviewAssessments(deps: { vault: VaultPort; language?: LanguagePreference }, ref: LessonRef): Promise<ReviewAssessmentsResponse> {
  const t = await serverMessagesFor(deps.language);
  const session = await deps.vault.readToday();
  const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  if (session === null || item === undefined) throw new HttpError(404, "not_found", t.reviewNotInTodaySession);
  // Um cartão respondido pode valer a avaliação da véspera, quando o envio falhou antes da virada do dia (ver answerCard).
  const recent = await deps.vault.listAssessments({ from: addDays(session.date, -1) });
  const assessments = item.cards.flatMap((card) => {
    const last = lastCardAssessment(recent, ref, card.id);
    if (last === undefined) return [];
    return card.status === "answered" || toLocalDate(new Date(last.answeredAt)) >= session.date ? [last] : [];
  });
  return { assessments };
}
