import { createHash } from "node:crypto";
import { directionFileName, discoveryFileName, savedFileName, emptyProgress, emptyReviewState, emptyRoutine, emptyStepAnswers, formatCourseMarkdown, formatLessonMarkdown, summarizeCourse, toLocalDate } from "@tino/core";
import type { Assessment, ConversationEntry, Course, DirectionRecord, DiscoveryEntry, Lesson, Plan, Profile, Progress, ReviewState, SavedItem, StepAnswersFile, Studies, TodaySession, VaultManifestEntry, VaultPort } from "@tino/core";

/** Vault em memória só para testes; os caminhos gravados ficam em `writes`. */
export function createMemoryVault(seed: { courses?: Course[]; lessons?: { courseId: string; lesson: Lesson }[]; profile?: Profile; plan?: Plan; today?: TodaySession } = {}) {
  const courses = new Map((seed.courses ?? []).map((c) => [c.id, c]));
  const lessons = new Map((seed.lessons ?? []).map((l) => [`${l.courseId}/${l.lesson.id}`, l.lesson]));
  let profile: Profile | null = seed.profile ?? null;
  let plan: Plan | null = seed.plan ?? null;
  let today: TodaySession | null = seed.today ?? null;
  const sessions: TodaySession[] = [];
  let progress: Progress = emptyProgress();
  let studies: Studies = { version: 1, archived: [] };
  let routine = emptyRoutine();
  let routineRevision = 0;
  let review: ReviewState = emptyReviewState();
  let stepAnswers: StepAnswersFile = emptyStepAnswers();
  const assessments = new Map<string, Assessment>();
  const discoveries = new Map<string, DiscoveryEntry>();
  const saved = new Map<string, SavedItem>();
  const directions = new Map<string, DirectionRecord>();
  const writes: string[] = [];

  const vault: VaultPort = {
    readToday: async () => today,
    writeToday: async (s) => void (today = s),
    archiveToday: async () => {
      if (today) sessions.push(today);
      today = null;
    },
    listSessions: async (sinceDate) => sessions.filter((session) => session.date >= sinceDate),
    async listCourses() {
      const summaries = [...courses.values()].map((c) =>
        summarizeCourse(c, [...lessons].filter(([key]) => key.startsWith(`${c.id}/`)).map(([, l]) => l)),
      );
      return { courses: summaries, issues: [] };
    },
    async readCourse(id) {
      const course = courses.get(id);
      return course ? { ok: true, value: course } : { ok: false, error: { message: `Curso "${id}" não existe.` } };
    },
    async readLesson(ref) {
      const lesson = lessons.get(`${ref.courseId}/${ref.lessonId}`);
      return lesson ? { ok: true, value: lesson } : { ok: false, error: { message: `Aula ${ref.courseId}/${ref.lessonId} não existe.` } };
    },
    async writeCourse(c) {
      courses.set(c.id, c);
      writes.push(`cursos/${c.id}/COURSE.md`);
    },
    async writeLesson(courseId, l) {
      lessons.set(`${courseId}/${l.id}`, l);
      writes.push(`cursos/${courseId}/${l.id}.md`);
    },
    readProgress: async () => progress,
    writeProgress: async (p) => void (progress = p),
    readStudies: async () => studies,
    writeStudies: async (s) => void (studies = s),
    readRoutine: async () => ({ routine, revision: routineRevision === 0 ? null : String(routineRevision), issue: null }),
    async writeRoutine(next, revision) {
      if (revision !== (routineRevision === 0 ? null : String(routineRevision))) return { ok: false, reason: "changed" };
      routine = next;
      routineRevision++;
      return { ok: true, revision: String(routineRevision) };
    },
    readReviewState: async () => review,
    writeReviewState: async (s) => void (review = s),
    readStepAnswers: async () => stepAnswers,
    writeStepAnswers: async (answers) => void (stepAnswers = answers),
    listAssessments: async (range = {}) =>
      [...assessments.values()].filter((a) => {
        const date = toLocalDate(new Date(a.answeredAt));
        return (range.from === undefined || date >= range.from) && (range.to === undefined || date <= range.to);
      }),
    saveAssessment: async (a) => void assessments.set(a.id, a),
    readProfile: async () => profile,
    async writeProfile(p) {
      profile = p;
      writes.push("perfil.md");
    },
    readPlan: async () => plan,
    async writePlan(p) {
      plan = p;
      writes.push("plano.md");
    },
    async writeDiscovery(entry) {
      const base = discoveryFileName(entry);
      let name = base;
      for (let n = 2; discoveries.has(`descobertas/${name}.md`); n++) name = `${base}-${n}`;
      const path = `descobertas/${name}.md`;
      discoveries.set(path, entry);
      writes.push(path);
      return path;
    },
    async readDiscovery(path) {
      const entry = discoveries.get(path);
      return entry ? { ok: true, value: entry } : { ok: false, error: { message: `Descoberta "${path}" não existe.` } };
    },
    listDirections: async () => [...directions.values()],
    async addDirection(file) {
      const name = directionFileName(file);
      const record = { ...file, name };
      directions.set(name, record);
      writes.push(`rumos/${name}.json`);
      return record;
    },
    async chooseDirection(name, chosen) {
      const record = directions.get(name);
      if (record) directions.set(name, { ...record, chosen });
      return record !== undefined;
    },
    listSaved: async () => [...saved.values()].sort((a, b) => (a.savedAt < b.savedAt ? -1 : a.savedAt > b.savedAt ? 1 : 0)),
    readSaved: async (id) => saved.get(id) ?? null,
    async addSaved(draft) {
      const base = savedFileName(draft);
      let id = base;
      for (let n = 2; saved.has(id); n++) id = `${base}-${n}`;
      const item = { ...draft, id };
      saved.set(id, item);
      writes.push(`entrada/${id}.json`);
      return item;
    },
    async writeSaved(item) {
      saved.set(item.id, item);
      writes.push(`entrada/${item.id}.json`);
    },
    readConversation: async (): Promise<ConversationEntry[]> => [],
    readLastConversationBefore: async () => null,
    appendConversation: async () => {},
    readCourseConversation: async (): Promise<ConversationEntry[]> => [],
    appendCourseConversation: async () => {},
    async manifest(): Promise<VaultManifestEntry[]> {
      const sha = (text: string) => createHash("sha256").update(text).digest("hex");
      const files = [
        ...[...courses.values()].map((c) => ({ path: `cursos/${c.id}/COURSE.md`, kind: "course" as const, courseId: c.id, lessonId: null, text: formatCourseMarkdown(c) })),
        ...[...lessons].map(([key, l]) => ({ path: `cursos/${key}.md`, kind: "lesson" as const, courseId: key.split("/")[0] ?? null, lessonId: l.id, text: formatLessonMarkdown(l) })),
      ];
      return files
        .map(({ text, ...rest }) => ({ ...rest, date: null, mtimeMs: 0, size: text.length, sha256: sha(text) }))
        .sort((a, b) => (a.path < b.path ? -1 : 1));
    },
    lessonFilePath: (ref) => `cursos/${ref.courseId}/${ref.lessonId}.md`,
    issues: () => [],
    watch: () => () => {},
  };
  return { vault, writes };
}
