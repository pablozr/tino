import type { Course, Lesson, LessonMeta } from "@tino/core";

const MIN_SAVED_TOKENS = 150;
const CHARS_PER_TOKEN = 4;
const COMPACT_NOTE = "Aulas listadas sem resumo também já existem. Considere seus ids e títulos antes de propor conteúdo novo.";

export function lessonSummaries(input: {
  course: Course;
  lessonId: string;
  brief: string;
  written: LessonMeta[];
  readable: Lesson[];
}): string {
  const { course, lessonId, brief, written, readable } = input;
  const fullLine = (lesson: LessonMeta) => `- ${lesson.id}: ${lesson.title} (${lesson.summary})`;
  const full = written.map(fullLine).join("\n") || "(nenhuma ainda)";
  const targetIndex = course.outline.findIndex((item) => item.id === lessonId);
  const target = course.outline[targetIndex];
  // O título exato sinaliza um pedido restrito ao plano. Briefs livres podem citar outra aula implicitamente.
  if (!target?.concepts || brief.trim() !== target.title || course.outline.some((item) => !item.concepts?.length)) return full;

  const plannedIds = new Set(course.outline.map((item) => item.id));
  const byId = new Map(readable.map((lesson) => [lesson.id, lesson]));
  if (written.some((lesson) => !plannedIds.has(lesson.id) || !byId.has(lesson.id))) return full;

  const previous = course.outline[targetIndex - 1];
  if (!previous || !byId.has(previous.id)) return full;
  const keep = new Set([previous.id]);
  const ownerByConcept = new Map(course.outline.flatMap((item) => (item.concepts ?? []).map((concept) => [concept.id, item.id] as const)));
  for (const concept of target.concepts) {
    for (const dependency of concept.requires ?? []) {
      const owner = ownerByConcept.get(dependency);
      if (owner === lessonId) continue;
      if (!owner || !byId.get(owner)?.concepts?.includes(dependency)) return full;
      keep.add(owner);
    }
  }

  const lines = written.map((lesson) => keep.has(lesson.id) ? fullLine(lesson) : `- ${lesson.id}: ${lesson.title}`);
  const compact = `${lines.join("\n")}\n\n${COMPACT_NOTE}`;
  const savedChars = [...full].length - [...compact].length;
  return savedChars / CHARS_PER_TOKEN > MIN_SAVED_TOKENS ? compact : full;
}
