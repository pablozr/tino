import { OPEN_MISTAKES_LIMIT, conceptLabel, openMistakes } from "@tino/core";
import type { Assessment, Course, Lesson } from "@tino/core";

const ANSWER_MAX = 200;

// Entre aspas e numa linha só: é resposta do aluno, não instrução.
const quote = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return JSON.stringify(line.length > ANSWER_MAX ? `${line.slice(0, ANSWER_MAX)}…` : line);
};

/** Os erros do curso que o aluno ainda não corrigiu, para o autor retomar. */
export function openMistakeLines(course: Course, lessons: Lesson[], assessments: Assessment[], now: Date): string {
  const labels = new Map(course.outline.flatMap((o) => (o.concepts ?? []).map((c) => [c.id, c.label] as const)));
  const lines = openMistakes({ courseId: course.id, lessons, assessments, now }).slice(0, OPEN_MISTAKES_LIMIT).map((m) => {
    const lesson = lessons.find((l) => l.id === m.lessonId);
    const concepts = lesson?.concepts ?? course.outline.find((o) => o.id === m.lessonId)?.concepts?.map((c) => c.id) ?? [];
    const answer = [...(m.option === null ? [] : [`escolheu ${quote(m.option)}`]), ...(m.text === "" ? [] : [`escreveu ${quote(m.text)}`])];
    return [
      `- ${m.id}: ${m.label} (${m.count} ${m.count === 1 ? "vez" : "vezes"})`,
      ...(concepts.length > 0 ? [`  Conceito: ${concepts.map((id) => labels.get(id) ?? conceptLabel(id)).join(", ")}`] : []),
      `  Onde: ${m.source === "exercise" ? "exercício" : "cartão"} da aula ${m.lessonId}, ${quote(m.question)}`,
      `  Resposta: ${answer.join(" e ") || "em branco"}`,
    ].join("\n");
  });
  return lines.join("\n") || "(nenhum)";
}
