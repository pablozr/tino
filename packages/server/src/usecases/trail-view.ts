import { buildTrail, lessonRefKey } from "@tino/core";
import type { Course, Lesson, Trail, VaultPort } from "@tino/core";

/** Aulas já escritas do plano do curso, por lessonId; itens sem aula escrita ficam de fora. */
export async function readOutlineLessons(vault: VaultPort, course: Course): Promise<Map<string, Lesson>> {
  const lessons = new Map<string, Lesson>();
  for (const item of course.outline) {
    const found = await vault.readLesson({ courseId: course.id, lessonId: item.id });
    if (found.ok) lessons.set(item.id, found.value);
  }
  return lessons;
}

/** Trilha de conceitos do curso a partir das aulas, das avaliações e do progresso; null quando o curso não existe. */
export async function buildTrailView(vault: VaultPort, courseId: string): Promise<Trail | null> {
  const found = await vault.readCourse(courseId);
  if (!found.ok) return null;
  const course = found.value;
  const [lessons, assessments, progress] = await Promise.all([readOutlineLessons(vault, course), vault.listAssessments(), vault.readProgress()]);
  const otherLessons = new Map<string, Lesson>();
  for (const a of assessments) {
    const key = lessonRefKey(a.item);
    if (a.item.courseId === course.id || otherLessons.has(key)) continue;
    const other = await vault.readLesson({ courseId: a.item.courseId, lessonId: a.item.lessonId });
    if (other.ok) otherLessons.set(key, other.value);
  }
  const completedLessonIds = new Set(course.outline.filter((i) => lessonRefKey({ courseId: course.id, lessonId: i.id }) in progress.lessons).map((i) => i.id));
  return buildTrail({ course, lessons, otherLessons, assessments, completedLessonIds });
}
