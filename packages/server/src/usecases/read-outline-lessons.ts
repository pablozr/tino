import type { Course, Lesson, VaultPort } from "@tino/core";

/** Aulas já escritas do plano do curso, por lessonId; itens sem aula escrita ficam de fora. */
export async function readOutlineLessons(vault: VaultPort, course: Course): Promise<Map<string, Lesson>> {
  const reads = await Promise.all(course.outline.map((item) => vault.readLesson({ courseId: course.id, lessonId: item.id })));
  const lessons = new Map<string, Lesson>();
  reads.forEach((found, i) => {
    if (found.ok) lessons.set(course.outline[i]!.id, found.value);
  });
  return lessons;
}
