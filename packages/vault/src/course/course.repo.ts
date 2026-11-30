import { mkdir } from "node:fs/promises";
import { courseIdSchema, formatCourseMarkdown, formatLessonMarkdown, lessonIdSchema, parseCourseMarkdown, parseLessonMarkdown, summarizeCourse } from "@tino/core";
import type { Course, CourseSummary, Lesson, LessonRef, Result, VaultIssue } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { courseDir, courseFile, coursesDir, lessonFile, relativeToRoot } from "../fs/paths.ts";

const COURSE_FILE_NAME = "COURSE.md";

function byKey<T>(key: (item: T) => string): (a: T, b: T) => number {
  return (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}

export function createCourseRepo(root: string, book: IssueBook) {
  // Cada escrita invalida as leituras em andamento: elas só mexem no book se nenhuma escrita aconteceu desde que começaram.
  let writeEpoch = 0;

  async function readCourse(id: string): Promise<Result<Course>> {
    if (!courseIdSchema.safeParse(id).success) {
      return { ok: false, error: { path: `cursos/${id}`, message: `id de curso inválido: "${id}".` } };
    }
    const ticket = writeEpoch;
    const file = courseFile(root, id);
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
    if (text === null) return { ok: false, error: { path: rel, message: `Curso "${id}" não encontrado.` } };
    const parsed = parseCourseMarkdown(id, text);
    if (!parsed.ok) {
      if (ticket === writeEpoch) book.set(rel, parsed.error.message);
      return { ok: false, error: { ...parsed.error, path: rel } };
    }
    if (ticket === writeEpoch) book.clear(rel);
    return parsed;
  }

  async function readLesson(ref: LessonRef): Promise<Result<Lesson>> {
    if (!courseIdSchema.safeParse(ref.courseId).success) {
      return { ok: false, error: { path: `cursos/${ref.courseId}`, message: `id de curso inválido: "${ref.courseId}".` } };
    }
    if (!lessonIdSchema.safeParse(ref.lessonId).success) {
      return { ok: false, error: { path: `cursos/${ref.courseId}/${ref.lessonId}.md`, message: `id de aula inválido: "${ref.lessonId}".` } };
    }
    const ticket = writeEpoch;
    const file = lessonFile(root, ref.courseId, ref.lessonId);
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
    if (text === null) return { ok: false, error: { path: rel, message: `Aula "${ref.courseId}/${ref.lessonId}" não encontrada.` } };
    const parsed = parseLessonMarkdown(ref.lessonId, text);
    if (!parsed.ok) {
      if (ticket === writeEpoch) book.set(rel, parsed.error.message);
      return { ok: false, error: { ...parsed.error, path: rel } };
    }
    if (ticket === writeEpoch) book.clear(rel);
    return parsed;
  }

  async function readCourseLessons(courseId: string, issues: VaultIssue[]): Promise<Lesson[]> {
    const names = (await listEntries(courseDir(root, courseId)))
      .filter((e) => e.isFile() && e.name.endsWith(".md") && e.name !== COURSE_FILE_NAME)
      .map((e) => e.name);
    const results = await Promise.all(names.map((name) => readLesson({ courseId, lessonId: name.slice(0, -".md".length) })));
    const lessons: Lesson[] = [];
    results.forEach((result, index) => {
      if (result.ok) {
        lessons.push(result.value);
        return;
      }
      const fallback = `cursos/${courseId}/${names[index]}`;
      const path = result.error.path ?? fallback;
      issues.push({ path, message: result.error.message });
    });
    return lessons;
  }

  async function listCourses(): Promise<{ courses: CourseSummary[]; issues: VaultIssue[] }> {
    const ticket = writeEpoch;
    const issues: VaultIssue[] = [];
    const dirs = (await listEntries(coursesDir(root))).filter((e) => e.isDirectory());
    const summaries = await Promise.all(
      dirs.map(async (dir): Promise<CourseSummary | null> => {
        const course = await readCourse(dir.name);
        if (!course.ok) {
          const path = course.error.path ?? `cursos/${dir.name}`;
          issues.push({ path, message: course.error.message });
          return null;
        }
        return summarizeCourse(course.value, await readCourseLessons(dir.name, issues));
      }),
    );
    if (ticket === writeEpoch) book.replaceUnder("cursos/", issues);
    return {
      courses: summaries.filter((s) => s !== null).sort(byKey((s) => s.id)),
      issues: issues.sort(byKey((i) => i.path)),
    };
  }

  async function writeCourse(course: Course): Promise<void> {
    writeEpoch++;
    const file = courseFile(root, course.id);
    await writeFileAtomic(file, formatCourseMarkdown(course));
    book.clear(relativeToRoot(root, file));
  }

  async function writeLesson(courseId: string, lesson: Lesson): Promise<void> {
    writeEpoch++;
    const file = lessonFile(root, courseId, lesson.id);
    await mkdir(courseDir(root, courseId), { recursive: true });
    await writeFileAtomic(file, formatLessonMarkdown(lesson));
    book.clear(relativeToRoot(root, file));
  }

  return { listCourses, readCourse, readLesson, writeCourse, writeLesson };
}
