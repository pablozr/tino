import { buildTrail, lessonRefKey, unlinkedRequires } from "@tino/core";
import type { Lesson, LessonRef, Trail, VaultPort } from "@tino/core";
import { readOutlineLessons } from "./read-outline-lessons.ts";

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
  const trail = buildTrail({ course, lessons, otherLessons, assessments, completedLessonIds, reviewState, now });
  const unlinked = unlinkedRequires(course, lessons);
  return { ...trail, units: trail.units.map((unit) => ({ ...unit, ...(unlinked.has(unit.lessonId) && { unlinked: unlinked.get(unit.lessonId) }) })) };
}
