import type { NextStepItem, ReviewCardRef, ShortStep } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import type { todayMessages } from "./messages.ts";
import { sameLesson } from "./preparation.ts";

type Messages = (typeof todayMessages)["pt"];
/** O passo que tem título e botão próprios; escolher o rumo e fechar o teste têm tela à parte. */
type WorkStep = Exclude<NextStepItem, { kind: "choose_direction" | "close_trial" }> | ShortReview;
/** A parte da revisão que cabe no tempo pedido, com os cartões escolhidos. */
type ShortReview = Pick<Extract<NextStepItem, { kind: "review" }>, "kind" | "lessons" | "minutes"> & {
  cards: ReviewCardRef[];
  reason: { code: "fits"; remaining: number };
};

/** O passo curto no formato que a tela mostra; `null` quando ele não traz o que fazer. */
export function shortWorkStep(step: ShortStep | null | undefined): WorkStep | null {
  if (!step || step.kind === "choose_direction") return null;
  if (step.kind !== "review") return step;
  const lessons: ShortReview["lessons"] = [];
  for (const { lessonRef } of step.cards) {
    const known = lessons.find((lesson) => sameLesson(lesson.lessonRef, lessonRef));
    if (known) known.cards += 1;
    else lessons.push({ lessonRef, cards: 1 });
  }
  return { kind: "review", lessons, minutes: step.minutes, cards: step.cards, reason: { code: "fits", remaining: step.remaining } };
}

export function reasonText({ reason }: WorkStep, text: Messages): string {
  switch (reason.code) {
    case "review_started":
      return text.reasons.started(reason.answered, reason.total);
    case "cards_due": {
      const { due, early, requiredByNext, sureWrong, fragilePart } = reason;
      return `${due ? text.reasons.due(due) : text.reasons.onlyEarly(early)}${due && early ? text.reasons.early(early) : ""}${requiredByNext ? text.reasons.required(requiredByNext, due + early) : ""}${sureWrong ? text.reasons.sureWrong(sureWrong) : ""}${fragilePart === null ? "" : text.reasons.fragilePart(fragilePart)}.`;
    }
    case "weak_base":
      return reason.mistake === null ? text.reasons.weakBase : `${text.reasons.weakBaseMistake} “${reason.mistake}”.`;
    case "lesson_started":
      return text.reasons.lessonStarted;
    case "next_lesson":
      return reason.done === 0 ? text.reasons.firstLesson : text.reasons.nextLesson(reason.done, reason.total);
    case "lesson_not_written":
      return text.reasons.notWritten;
    case "fits":
      return text.reasons.fits(reason.remaining);
  }
}

/** Para onde o botão leva. Preparar não leva a lugar nenhum: acontece na própria tela. */
export function stepHref(step: Exclude<WorkStep, { kind: "prepare_lesson" }>): string {
  if (step.kind === "continue_lesson" || step.kind === "start_lesson" || step.kind === "revisit_lesson") return routeHref({ screen: "lesson", ...step.lessonRef, from: "today" });
  if ("cards" in step) return routeHref({ screen: "review", cards: step.cards });
  // Cartões de duas ou mais aulas abrem misturados (card 501).
  const [only, second] = step.lessons;
  return routeHref({ screen: "review", ...(only && !second ? only.lessonRef : {}) });
}
