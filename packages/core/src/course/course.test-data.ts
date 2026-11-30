import type { CourseSummary } from "./course.types.ts";

export function sampleSummary(id: string, lessonIds: string[], plannedIds: string[] = []): CourseSummary {
  return {
    id,
    title: `Curso ${id}`,
    goal: "meta",
    lessons: lessonIds.map((lessonId) => ({
      id: lessonId,
      title: `Aula ${lessonId}`,
      summary: `resumo ${lessonId}`,
      minutes: 15,
      hasCheck: true,
      written: true as const,
    })),
    planned: plannedIds.map((plannedId) => ({ id: plannedId, title: `Planejada ${plannedId}` })),
    total: lessonIds.length + plannedIds.length,
  };
}
