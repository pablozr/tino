import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { emptyStepAnswers } from "../lesson/step-answers.schema.ts";
import { directionFileSchema } from "./direction.schema.ts";
import { directionFileSample } from "./direction.test-data.ts";
import { trialClosing } from "./trial.rules.ts";

const courseId = "avaliar-agentes-1";
// 10 dias a partir de 31/12: o último é 09/01.
const chosen = { directionId: "avaliar-agentes", at: "2026-12-31T12:00:00.000Z", courseId };
const record = { ...directionFileSample({ chosen }), name: "2026-12-31-avaliar" };
const course = { id: courseId, lessons: [{ id: "01-a" }, { id: "02-b" }], planned: [], total: 5 } as unknown as CourseSummary;
const answer = (course: string, day: string) => ({ item: { target: "exercise", courseId: course, lessonId: "01-a" }, answeredAt: `${day}T12:00:00.000Z` }) as Assessment;
const base = { record, today: "2027-01-10", course, progress: { version: 1 as const, lessons: {} }, assessments: [] as Assessment[], stepAnswers: emptyStepAnswers() };

describe("trialClosing", () => {
  it("só aparece depois do último dia do teste", () => {
    expect(trialClosing({ ...base, today: "2027-01-09" })).toBeNull();
    expect(trialClosing(base)).toMatchObject({ name: "2026-12-31-avaliar", title: "Direção avaliar-agentes", question: "Gosto de revisar?", goodSign: "Você acha um problema sozinho.", endedOn: "2027-01-09" });
  });

  it("some depois de respondido e sem direção escolhida", () => {
    const closed = { at: "2027-01-10T12:00:00.000Z", outcome: "continue" as const };
    expect(trialClosing({ ...base, record: { ...record, chosen: { ...chosen, closed } } })).toBeNull();
    expect(trialClosing({ ...base, record: { ...record, chosen: null } })).toBeNull();
  });

  it("conta o que foi feito no curso do teste, uma vez por dia e sem o que veio antes", () => {
    const progress = { version: 1 as const, lessons: { [`${courseId}/01-a`]: { completedAt: "2027-01-02T15:00:00.000Z" }, "outro/01-a": { completedAt: "2027-01-03T15:00:00.000Z" } } };
    const assessments = [answer(courseId, "2027-01-02"), answer(courseId, "2027-01-05"), answer(courseId, "2026-12-20"), answer("outro", "2027-01-06")];
    expect(trialClosing({ ...base, progress, assessments })).toMatchObject({ studied: 2, lessons: 1, total: 5 });
  });

  it("dia em que só houve resposta a passo de aula do curso também conta", () => {
    const steps = (day: string) => ({ um: { asked: "q", check: 1, at: { check: `${day}T12:00:00.000Z` } } });
    const stepAnswers = { version: 1 as const, lessons: { [`${courseId}/01-a`]: steps("2027-01-03"), "outro/01-a": steps("2027-01-04") } };
    expect(trialClosing({ ...base, stepAnswers, assessments: [answer(courseId, "2027-01-02")] })).toMatchObject({ studied: 2, lessons: 0 });
  });

  it("sem estudo ou sem curso criado, devolve zeros", () => {
    expect(trialClosing(base)).toMatchObject({ studied: 0, lessons: 0, total: 5 });
    expect(trialClosing({ ...base, course: null })).toMatchObject({ studied: 0, lessons: 0, total: 0 });
  });
});

it("rumo gravado antes do fechamento continua válido, e um desfecho desconhecido não", () => {
  expect(directionFileSchema.parse(directionFileSample({ chosen })).chosen).toEqual(chosen);
  expect(directionFileSchema.safeParse({ ...directionFileSample(), chosen: { ...chosen, closed: { at: chosen.at, outcome: "quit" } } }).success).toBe(false);
});
