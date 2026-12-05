import { buildTrail, lessonRefKey } from "@tino/core";
import type { Course, Lesson, LessonRef, Trail, VaultPort } from "@tino/core";

/** Aulas já escritas do plano do curso, por lessonId; itens sem aula escrita ficam de fora. */
export async function readOutlineLessons(vault: VaultPort, course: Course): Promise<Map<string, Lesson>> {
  const reads = await Promise.all(course.outline.map((item) => vault.readLesson({ courseId: course.id, lessonId: item.id })));
  const lessons = new Map<string, Lesson>();
  reads.forEach((found, i) => {
    if (found.ok) lessons.set(course.outline[i]!.id, found.value);
  });
  return lessons;
}

/** Trilha de conceitos do curso a partir das aulas, das avaliações, dos cartões de revisão e do progresso; null quando o curso não existe. */
export async function buildTrailView(vault: VaultPort, courseId: string, now: Date): Promise<Trail | null> {
  const found = await vault.readCourse(courseId);
  if (!found.ok) return null;
  const course = found.value;
  const [lessons, assessments, progress, reviewState] = await Promise.all([readOutlineLessons(vault, course), vault.listAssessments(), vault.readProgress(), vault.readReviewState()]);
  const otherRefs = new Map<string, LessonRef>();
  for (const a of assessments) {
    if (a.status === "corrigida" && a.item.courseId !== course.id) otherRefs.set(lessonRefKey(a.item), { courseId: a.item.courseId, lessonId: a.item.lessonId });
  }
  const otherReads = await Promise.all([...otherRefs].map(async ([key, ref]) => [key, await vault.readLesson(ref)] as const));
  const otherLessons = new Map<string, Lesson>();
  for (const [key, other] of otherReads) {
    if (other.ok) otherLessons.set(key, other.value);
  }
  const completedLessonIds = new Set(course.outline.filter((i) => lessonRefKey({ courseId: course.id, lessonId: i.id }) in progress.lessons).map((i) => i.id));
  return buildTrail({ course, lessons, otherLessons, assessments, completedLessonIds, reviewState, now });
}
