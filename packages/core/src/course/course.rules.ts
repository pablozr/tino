import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonMeta } from "../lesson/lesson.rules.ts";
import type { Course, CourseSummary } from "./course.types.ts";

// Aulas do outline na ordem do outline; escritas fora dele vão para o fim, por id.
export function summarizeCourse(course: Course, lessons: Lesson[]): CourseSummary {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const inOutline = new Set(course.outline.map((o) => o.id));
  const extras = lessons.filter((l) => !inOutline.has(l.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const written = [...course.outline.flatMap((o) => byId.get(o.id) ?? []), ...extras];
  const planned = course.outline.filter((o) => !byId.has(o.id));
  return {
    id: course.id,
    title: course.title,
    goal: course.goal,
    lessons: written.map((l) => ({ ...lessonMeta(l), written: true as const })),
    planned,
    total: written.length + planned.length,
  };
}
