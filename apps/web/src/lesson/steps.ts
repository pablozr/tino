import type { LessonRef, SessionItem } from "@tino/core";
import { routeHref } from "../app/routes.ts";

function isLesson(item: SessionItem, ref: LessonRef): boolean {
  return item.kind === "lesson" && item.lessonRef.courseId === ref.courseId && item.lessonRef.lessonId === ref.lessonId;
}

/** Posição da aula na sessão do dia, ou -1 quando ela não é um passo. */
export function stepIndex(items: SessionItem[], ref: LessonRef): number {
  return items.findIndex((item) => isLesson(item, ref));
}

/** Aulas abrem no player; a revisão só existe na tela Hoje. */
export function stepHref(item: SessionItem): string {
  return item.kind === "lesson"
    ? routeHref({ screen: "lesson", ...item.lessonRef, from: "today" })
    : routeHref({ screen: "today" });
}

/** Para onde ir ao concluir a aula: o próximo item pendente da sessão, ou Hoje. */
export function nextPendingHref(items: SessionItem[], ref: LessonRef): string {
  const next = items.find((item) => item.status === "pending" && !isLesson(item, ref));
  return next ? stepHref(next) : routeHref({ screen: "today" });
}
