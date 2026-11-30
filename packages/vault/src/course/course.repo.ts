import { mkdir } from "node:fs/promises";
import { formatCourseMarkdown, formatLessonMarkdown, parseCourseMarkdown, parseLessonMarkdown, summarizeCourse } from "@tino/core";
import type { Course, CourseSummary, Lesson, LessonRef, Result, VaultIssue } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { createIssueBook } from "../fs/issue-book.ts";
import { listEntries, readText } from "../fs/markdown-files.ts";
import { courseDir, courseFile, coursesDir, lessonFile, relativeToRoot } from "../fs/paths.ts";

const COURSE_FILE_NAME = "COURSE.md";

function byKey<T>(key: (item: T) => string): (a: T, b: T) => number {
  return (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}

function invalidIdResult(error: unknown): Result<never> {
  return { ok: false, error: { path: "id", message: (error as Error).message } };
}

export function createCourseRepo(root: string, book: ReturnType<typeof createIssueBook>) {
  async function readCourseFile(id: string, file: string): Promise<Result<Course>> {
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
    if (text === null) return { ok: false, error: { path: rel, message: `Curso "${id}" não encontrado.` } };
    const parsed = parseCourseMarkdown(id, text);
    if (!parsed.ok) {
      book.set(rel, parsed.error.message);
      return { ok: false, error: { ...parsed.error, path: rel } };
    }
    book.clear(rel);
    return parsed;
  }

  async function readCourse(id: string): Promise<Result<Course>> {
    let file: string;
    try {
      file = courseFile(root, id);
    } catch (error) {
      return invalidIdResult(error);
    }
    return readCourseFile(id, file);
  }

  async function readLesson(ref: LessonRef): Promise<Result<Lesson>> {
    let file: string;
    try {
      file = lessonFile(root, ref.courseId, ref.lessonId);
    } catch (error) {
      return invalidIdResult(error);
    }
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
    if (text === null) return { ok: false, error: { path: rel, message: `Aula "${ref.courseId}/${ref.lessonId}" não encontrada.` } };
    const parsed = parseLessonMarkdown(ref.lessonId, text);
    if (!parsed.ok) {
      book.set(rel, parsed.error.message);
      return { ok: false, error: { ...parsed.error, path: rel } };
    }
    book.clear(rel);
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
      const path = result.error.path === undefined || result.error.path === "id" ? fallback : result.error.path;
      book.set(path, result.error.message);
      issues.push({ path, message: result.error.message });
    });
    return lessons;
  }

  async function listCourses(): Promise<{ courses: CourseSummary[]; issues: VaultIssue[] }> {
    book.clearUnder("cursos/");
    const issues: VaultIssue[] = [];
    const dirs = (await listEntries(coursesDir(root))).filter((e) => e.isDirectory());
    const summaries = await Promise.all(
      dirs.map(async (dir): Promise<CourseSummary | null> => {
        const course = await readCourse(dir.name);
        if (!course.ok) {
          const path = course.error.path === "id" ? `cursos/${dir.name}` : (course.error.path ?? `cursos/${dir.name}`);
          book.set(path, course.error.message);
          issues.push({ path, message: course.error.message });
          return null;
        }
        return summarizeCourse(course.value, await readCourseLessons(dir.name, issues));
      }),
    );
    return {
      courses: summaries.filter((s) => s !== null).sort(byKey((s) => s.id)),
      issues: issues.sort(byKey((i) => i.path)),
    };
  }

  async function writeCourse(course: Course): Promise<void> {
    const file = courseFile(root, course.id);
    await writeFileAtomic(file, formatCourseMarkdown(course));
    book.clear(relativeToRoot(root, file));
  }

  async function writeLesson(courseId: string, lesson: Lesson): Promise<void> {
    const file = lessonFile(root, courseId, lesson.id);
    await mkdir(courseDir(root, courseId), { recursive: true });
    await writeFileAtomic(file, formatLessonMarkdown(lesson));
    book.clear(relativeToRoot(root, file));
  }

  return { listCourses, readCourse, readLesson, writeCourse, writeLesson };
}
