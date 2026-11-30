import { listH3 } from "../shared/markdown-sections.rules.ts";
import type { ExerciseKind, Lesson, LessonMeta, LessonRef, PublicLesson, Rubric } from "./lesson.types.ts";

const KIND_LABELS: Record<ExerciseKind, string> = {
  decidir: "Decidir",
  prever: "Prever",
  revisar: "Revisar",
  explicar: "Explicar de volta",
  especificar: "Especificar",
};

export function toPublicLesson(l: Lesson): PublicLesson {
  const { rubric: _rubric, ...exercise } = l.exercise;
  return { ...l, exercise };
}

export function revealRubric(l: Lesson): Rubric {
  return l.exercise.rubric;
}

export function lessonMeta(l: Lesson): LessonMeta {
  return { id: l.id, title: l.title, summary: l.summary, minutes: l.minutes, hasCheck: l.check !== undefined };
}

export function exerciseKindLabel(kind: ExerciseKind): string {
  return KIND_LABELS[kind];
}

export function lessonRefKey(ref: LessonRef): string {
  return `${ref.courseId}/${ref.lessonId}`;
}

export function headingAnchor(text: string): string {
  const slug = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "secao";
}

export function lessonOutline(l: Lesson): { anchor: string; label: string }[] {
  const used = new Set<string>(["exemplo", "exercicio", "checagem"]);
  const entries = listH3(l.explanation).map((label) => {
    const base = headingAnchor(label);
    let anchor = base;
    for (let n = 2; used.has(anchor); n++) anchor = `${base}-${n}`;
    used.add(anchor);
    return { anchor, label };
  });
  entries.push({ anchor: "exemplo", label: "Exemplo" });
  entries.push({ anchor: "exercicio", label: `Exercício: ${exerciseKindLabel(l.exercise.kind)}` });
  if (l.check) entries.push({ anchor: "checagem", label: "Checagem" });
  return entries;
}
