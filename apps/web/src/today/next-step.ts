import type { NextStepItem } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import type { todayMessages } from "./messages.ts";

type Messages = (typeof todayMessages)["pt"];
/** O passo que tem título e botão próprios; escolher o rumo tem tela à parte. */
type WorkStep = Exclude<NextStepItem, { kind: "choose_direction" }>;

export function reasonText({ reason }: WorkStep, text: Messages): string {
  switch (reason.code) {
    case "review_started":
      return text.reasons.started(reason.answered, reason.total);
    case "cards_due": {
      const { due, early, requiredByNext } = reason;
      return `${text.reasons.due(due)}${early ? text.reasons.early(early) : ""}${requiredByNext ? text.reasons.required(requiredByNext, due + early) : ""}.`;
    }
    case "lesson_started":
      return text.reasons.lessonStarted;
    case "next_lesson":
      return reason.done === 0 ? text.reasons.firstLesson : text.reasons.nextLesson(reason.done, reason.total);
    case "lesson_not_written":
      return text.reasons.notWritten;
  }
}

/** Para onde o botão leva. Preparar não leva a lugar nenhum: acontece na própria tela. */
export function stepHref(step: Exclude<WorkStep, { kind: "prepare_lesson" }>): string {
  if (step.kind === "continue_lesson" || step.kind === "start_lesson") return routeHref({ screen: "lesson", ...step.lessonRef, from: "today" });
  // Cartões de duas ou mais aulas abrem misturados (card 501).
  const [only, second] = step.lessons;
  return routeHref({ screen: "review", ...(only && !second ? only.lessonRef : {}) });
}
