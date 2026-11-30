import { mkdir, stat } from "node:fs/promises";
import { courseIdSchema, formatCourseMarkdown, formatLessonMarkdown, lessonIdSchema, parseCourseMarkdown, parseLessonMarkdown, summarizeCourse } from "@tino/core";
import type { Course, CourseSummary, Lesson, LessonRef, Result, VaultIssue } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { courseDir, courseFile, coursesDir, lessonFile, relativeToRoot } from "../fs/paths.ts";

const COURSE_FILE_NAME = "COURSE.md";
// Arquivo modificado há menos que isso pode mudar de novo dentro da resolução do mtime, então não entra no cache.
const CACHE_SETTLE_MS = 2000;

function byKey<T>(key: (item: T) => string): (a: T, b: T) => number {
  return (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}

export function createCourseRepo(root: string, book: IssueBook) {
  // Cada escrita invalida as leituras em andamento: elas só mexem no book se nenhuma escrita aconteceu desde que começaram.
  let writeEpoch = 0;
  const parseCache = new Map<string, { mtimeMs: number; size: number; result: Result<Course> | Result<Lesson> }>();

  /** Lê e parseia um arquivo, reaproveitando o resultado enquanto mtime e tamanho não mudam. `null` = arquivo ausente. */
  async function parseFile<T extends Course | Lesson>(file: string, parse: (text: string) => Result<T>): Promise<Result<T> | null> {
    let info;
    try {
      info = await stat(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        parseCache.delete(file);
        return null;
      }
      throw error;
    }
    const hit = parseCache.get(file);
    if (hit && hit.mtimeMs === info.mtimeMs && hit.size === info.size) return hit.result as Result<T>;
    const text = await readText(file);
    if (text === null) {
      parseCache.delete(file);
      return null;
    }
    const result = parse(text);
    if (info.mtimeMs < Date.now() - CACHE_SETTLE_MS) parseCache.set(file, { mtimeMs: info.mtimeMs, size: info.size, result });
    return result;
  }

  async function readCourse(id: string): Promise<Result<Course>> {
    if (!courseIdSchema.safeParse(id).success) {
      return { ok: false, error: { path: `cursos/${id}`, message: `id de curso inválido: "${id}".` } };
    }
    const ticket = writeEpoch;
    const file = courseFile(root, id);
    const rel = relativeToRoot(root, file);
    const parsed = await parseFile(file, (text) => parseCourseMarkdown(id, text));
    if (parsed === null) return { ok: false, error: { path: rel, message: `Curso "${id}" não encontrado.` } };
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
    const parsed = await parseFile(file, (text) => parseLessonMarkdown(ref.lessonId, text));
    if (parsed === null) return { ok: false, error: { path: rel, message: `Aula "${ref.courseId}/${ref.lessonId}" não encontrada.` } };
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
    parseCache.delete(file);
    await writeFileAtomic(file, formatCourseMarkdown(course));
    book.clear(relativeToRoot(root, file));
  }

  async function writeLesson(courseId: string, lesson: Lesson): Promise<void> {
    writeEpoch++;
    const file = lessonFile(root, courseId, lesson.id);
    parseCache.delete(file);
    await mkdir(courseDir(root, courseId), { recursive: true });
    await writeFileAtomic(file, formatLessonMarkdown(lesson));
    book.clear(relativeToRoot(root, file));
  }

  return { listCourses, readCourse, readLesson, writeCourse, writeLesson };
}
