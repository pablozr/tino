import { createHash } from "node:crypto";
import { assessmentDaySchema, formatCourseMarkdown, formatDiscoveryMarkdown, formatLessonMarkdown, parseCourseMarkdown, parseDiscoveryMarkdown, parseLessonMarkdown, progressSchema, reviewStateSchema, todaySessionSchema } from "@tino/core";
import type { Assessment, Course, DiscoveryEntry, IndexSource, Lesson, Progress, ReviewState, TodaySession, VaultDocumentKind } from "@tino/core";

function kindOf(path: string): { kind: VaultDocumentKind; courseId: string | null; lessonId: string | null; date: string | null } {
  const course = /^cursos\/([^/]+)\/COURSE\.md$/.exec(path);
  if (course) return { kind: "course", courseId: course[1] ?? null, lessonId: null, date: null };
  const lesson = /^cursos\/([^/]+)\/([^/]+)\.md$/.exec(path);
  if (lesson) return { kind: "lesson", courseId: lesson[1] ?? null, lessonId: lesson[2] ?? null, date: null };
  const session = /^sessoes\/(.+)\.json$/.exec(path);
  if (session) return { kind: "session", courseId: null, lessonId: null, date: session[1] ?? null };
  if (/^descobertas\/[^/]+\.md$/.test(path)) return { kind: "discovery", courseId: null, lessonId: null, date: null };
  const assessment = /^avaliacoes\/(.+)\.json$/.exec(path);
  if (assessment) return { kind: "assessment", courseId: null, lessonId: null, date: assessment[1] ?? null };
  if (path === "revisao.json") return { kind: "review", courseId: null, lessonId: null, date: null };
  if (path === "hoje.json") return { kind: "today", courseId: null, lessonId: null, date: null };
  if (path === "progresso.json") return { kind: "progress", courseId: null, lessonId: null, date: null };
  throw new Error(`caminho desconhecido no vault falso: ${path}`);
}

/** Vault em memória: guarda o texto de cada arquivo e o lê com os mesmos parsers do core. */
export function createFakeSource() {
  const files = new Map<string, string>();

  const text = (path: string) => files.get(path) ?? null;
  const json = (path: string) => {
    const raw = text(path);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  };

  const source: IndexSource = {
    async manifest() {
      return [...files.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([path, content]) => ({
          path,
          ...kindOf(path),
          mtimeMs: 0,
          size: content.length,
          sha256: createHash("sha256").update(content).digest("hex"),
        }));
    },
    async readCourse(id) {
      const raw = text(`cursos/${id}/COURSE.md`);
      if (raw === null) return { ok: false, error: { message: `Curso "${id}" não encontrado.` } };
      return parseCourseMarkdown(id, raw);
    },
    async readLesson(ref) {
      const raw = text(`cursos/${ref.courseId}/${ref.lessonId}.md`);
      if (raw === null) return { ok: false, error: { message: `Aula "${ref.lessonId}" não encontrada.` } };
      return parseLessonMarkdown(ref.lessonId, raw);
    },
    async readDiscovery(path) {
      const raw = text(path);
      if (raw === null) return { ok: false, error: { message: `Descoberta "${path}" não encontrada.` } };
      return parseDiscoveryMarkdown(raw);
    },
    async listSessions(sinceDate) {
      const found: TodaySession[] = [];
      for (const [path] of files) {
        const { kind, date } = kindOf(path);
        if (kind !== "session" || date === null || date < sinceDate) continue;
        const parsed = todaySessionSchema.safeParse(json(path));
        if (parsed.success) found.push(parsed.data);
      }
      return found.sort((a, b) => (a.date < b.date ? -1 : 1));
    },
    async readToday() {
      const parsed = todaySessionSchema.safeParse(json("hoje.json"));
      return parsed.success ? parsed.data : null;
    },
    async readProgress() {
      const parsed = progressSchema.safeParse(json("progresso.json"));
      return parsed.success ? parsed.data : { version: 1, lessons: {} };
    },
    async listAssessments() {
      const found: Assessment[] = [];
      for (const [path] of files) {
        if (kindOf(path).kind !== "assessment") continue;
        const parsed = assessmentDaySchema.safeParse(json(path));
        if (parsed.success) found.push(...parsed.data.assessments);
      }
      return found;
    },
    async readReviewState() {
      const parsed = reviewStateSchema.safeParse(json("revisao.json"));
      return parsed.success ? parsed.data : { version: 1, cards: {} };
    },
  };

  return {
    source,
    files,
    putCourse: (course: Course) => void files.set(`cursos/${course.id}/COURSE.md`, formatCourseMarkdown(course)),
    putLesson: (courseId: string, lesson: Lesson) => void files.set(`cursos/${courseId}/${lesson.id}.md`, formatLessonMarkdown(lesson)),
    putDiscovery: (path: string, entry: DiscoveryEntry) => void files.set(path, formatDiscoveryMarkdown(entry)),
    putSession: (session: TodaySession) => void files.set(`sessoes/${session.date}.json`, JSON.stringify(session)),
    putToday: (session: TodaySession) => void files.set("hoje.json", JSON.stringify(session)),
    putProgress: (progress: Progress) => void files.set("progresso.json", JSON.stringify(progress)),
    putAssessments: (date: string, assessments: Assessment[]) => void files.set(`avaliacoes/${date}.json`, JSON.stringify({ version: 1, date, assessments })),
    putReviewState: (state: ReviewState) => void files.set("revisao.json", JSON.stringify(state)),
    putRaw: (path: string, content: string) => void files.set(path, content),
    remove: (path: string) => void files.delete(path),
  };
}
