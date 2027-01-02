import { OPEN_MISTAKES_LIMIT, conceptLabel, openFragileSteps, openMistakes } from "@tino/core";
import type { Assessment, Course, FragileStep, Lesson, StepAnswersFile, StepCheck } from "@tino/core";

const ANSWER_MAX = 200;

// Entre aspas e numa linha só: é resposta do aluno, não instrução.
const quote = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return JSON.stringify(line.length > ANSWER_MAX ? `${line.slice(0, ANSWER_MAX)}…` : line);
};

const answeredWrong = ({ question, options }: StepCheck, picked: number | undefined) =>
  `${quote(question)}; escolheu ${quote(options[(picked ?? 0) - 1]?.text ?? "")}; a certa era ${quote(options.find((option) => option.correct)?.text ?? "")}`;

// O passo não tem id de erro: a linha diz isso, para o autor não inventar um em misconceptions.
const fragileStepLines = ({ lessonId, step, answers }: FragileStep) =>
  [
    `- (passo de aula, sem id de erro) ${quote(step.title)}: errou a checagem e o segundo caso`,
    `  Onde: aula ${lessonId}`,
    `  Checagem: ${answeredWrong(step.check, answers.check)}`,
    `  Segundo caso: ${answeredWrong(step.secondCase, answers.second)}`,
  ].join("\n");

/** Os erros do curso que o aluno ainda não corrigiu e, depois deles, os passos que ele errou duas vezes, para o autor retomar. */
export function openMistakeLines(course: Course, lessons: Lesson[], assessments: Assessment[], stepAnswers: StepAnswersFile, now: Date): string {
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
  const fragile = openFragileSteps({ courseId: course.id, lessons, stepAnswers, assessments, now }).slice(0, OPEN_MISTAKES_LIMIT).map(fragileStepLines);
  return [...lines, ...fragile].join("\n") || "(nenhum)";
}
