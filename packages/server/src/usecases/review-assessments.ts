import type { LanguagePreference } from "@tino/core";
import { lastCardAssessment } from "@tino/core";
import type { LessonRef, ReviewAssessmentsResponse, ReviewItem, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/** A última avaliação de hoje de cada cartão de uma revisão da sessão de hoje; cartões ainda não respondidos ficam de fora. */
export async function reviewAssessments(deps: { vault: VaultPort; language?: LanguagePreference }, ref: LessonRef): Promise<ReviewAssessmentsResponse> {
  const t = await serverMessagesFor(deps.language);
  const session = await deps.vault.readToday();
  const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  if (session === null || item === undefined) throw new HttpError(404, "not_found", t.reviewNotInTodaySession);
  const day = await deps.vault.listAssessments({ from: session.date, to: session.date });
  const assessments = item.cards.flatMap((card) => {
    const last = lastCardAssessment(day, ref, card.id);
    return last === undefined ? [] : [last];
  });
  return { assessments };
}
