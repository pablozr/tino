import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import { sampleLesson, sampleSteps } from "../lesson/lesson.test-data.ts";
import { askedIn, emptyStepAnswers } from "../lesson/step-answers.schema.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import { openFragileSteps } from "./fragile-steps.rules.ts";

const now = new Date("2026-11-30T12:00:00-03:00");
const steps = sampleSteps();
const [first, second] = steps as [(typeof steps)[number], (typeof steps)[number]];
const lesson = sampleLesson({ id: "01-filas", steps });

/** No primeiro passo a certa é a 2 na checagem e a 3 no segundo caso. */
function answered(check: number, secondPick?: number, day = "11-20", step = first): StepAnswersFile["lessons"][string] {
  const at = `2026-${day}T10:00:00-03:00`;
  return { [step.id]: { asked: askedIn(step), check, ...(secondPick !== undefined && { second: secondPick }), at: { check: at, ...(secondPick !== undefined && { second: at }) } } };
}
const file = (answers: StepAnswersFile["lessons"][string], key = "backend/01-filas"): StepAnswersFile => ({ version: 1, lessons: { [key]: answers } });

function right(day: string, over: Partial<Assessment> = {}): Assessment {
  const answeredAt = `2026-${day}T11:00:00-03:00`;
  return {
    id: `a@${answeredAt}`, item: { target: "card", courseId: "backend", lessonId: "01-filas", cardId: "entrega" }, answer: { option: 2, text: "" }, answeredAt,
    elapsedMs: null, status: "corrigida", score: 100, option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: answeredAt, ...over,
  };
}
const open = (stepAnswers: StepAnswersFile, assessments: Assessment[] = [], lessons = [lesson]) =>
  openFragileSteps({ courseId: "backend", lessons, stepAnswers, assessments, now }).map(({ step }) => step.id);

describe("passos que ainda voltam", () => {
  it("errou a checagem e o segundo caso: volta", () => {
    expect(openFragileSteps({ courseId: "backend", lessons: [lesson], stepAnswers: file(answered(1, 1)), assessments: [], now })).toMatchObject([
      { courseId: "backend", lessonId: "01-filas", step: { id: first.id }, answers: { check: 1, second: 1 }, at: "2026-11-20T10:00:00-03:00" },
    ]);
  });

  it("errou só a checagem, ou ainda não respondeu o segundo caso: não volta", () => {
    expect(open(file(answered(1, 3)))).toEqual([]);
    expect(open(file(answered(1)))).toEqual([]);
    expect(open(file(answered(2)))).toEqual([]);
  });

  it("para de voltar quando acerta o cartão ou o exercício da aula em outro dia", () => {
    expect(open(file(answered(1, 1)), [right("11-21")])).toEqual([]);
    expect(open(file(answered(1, 1)), [right("11-21", { item: { target: "exercise", courseId: "backend", lessonId: "01-filas" } })])).toEqual([]);
  });

  it.each([
    { name: "acerto no mesmo dia", assessment: right("11-20") },
    { name: "acerto de antes", assessment: right("11-19") },
    { name: "chute certo", assessment: right("11-21", { answer: { text: "", confidence: "chute" } }) },
    { name: "resposta parcial", assessment: right("11-21", { score: 79 }) },
    { name: "resposta sem nota", assessment: right("11-21", { status: "pendente", score: null }) },
    { name: "acerto em outra aula", assessment: right("11-21", { item: { target: "exercise", courseId: "backend", lessonId: "02-cache" } }) },
    { name: "acerto na mesma aula de outro curso", assessment: right("11-21", { item: { target: "exercise", courseId: "outro", lessonId: "01-filas" } }) },
  ])("$name não encerra", ({ assessment }) => {
    expect(open(file(answered(1, 1)), [assessment])).toEqual([first.id]);
  });

  it("aula corrigida com pergunta nova, ou sem o passo: a resposta velha não conta", () => {
    const corrected = { ...first, check: { ...first.check, question: "Outra pergunta?" } };
    expect(open(file(answered(1, 1)), [], [{ ...lesson, steps: [corrected, second] }])).toEqual([]);
    expect(open(file(answered(1, 1)), [], [{ ...lesson, steps: [second] }])).toEqual([]);
    const { steps: _steps, ...noSteps } = lesson;
    expect(open(file(answered(1, 1)), [], [noSteps])).toEqual([]);
  });

  it("vem do mais recente ao mais antigo e some depois de 60 dias", () => {
    expect(open(file({ ...answered(1, 1, "11-10"), ...answered(2, 2, "11-12", second) }))).toEqual([second.id, first.id]);
    expect(open(file(answered(1, 1, "10-01")))).toEqual([first.id]);
    expect(open(file(answered(1, 1, "09-30")))).toEqual([]);
  });

  it("sem respostas de passos, ou com as de outro curso, não há nada a rever", () => {
    expect(open(emptyStepAnswers())).toEqual([]);
    expect(open(file(answered(1, 1), "outro/01-filas"))).toEqual([]);
  });
});
