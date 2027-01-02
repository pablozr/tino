import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import { emptyStepAnswers } from "../lesson/step-answers.schema.ts";
import type { SessionDaySummary } from "../progress/history.types.ts";
import { emptyProgress, markLessonDone } from "../progress/progress.rules.ts";
import type { Plan } from "../profile/profile.types.ts";
import { addDays } from "../shared/date.rules.ts";
import { buildProgressFacts } from "./progress-facts.rules.ts";

const today = "2026-12-10";
const courses = [sampleSummary("alfa", ["01-a", "02-b", "03-c"], ["04-d"])];
const plan: Plan = { currentCourse: "alfa", dailyMinutes: 30, startedOn: "2026-12-01", weeks: 8, body: "" };

const day = (date: string, itemsDone = 1): SessionDaySummary => ({
  date,
  source: "agent",
  itemsTotal: 2,
  itemsDone,
  minutesPlanned: 30,
  minutesDone: itemsDone * 15,
});
const stepAnswers = emptyStepAnswers();
const noon = (date: string): string => new Date(`${date}T12:00:00`).toISOString();

describe("buildProgressFacts", () => {
  it("sem dados: hasData falso e nada inventado", () => {
    const facts = buildProgressFacts({ today, plan: null, courses: [], progress: emptyProgress(), history: { sessions: [] }, assessments: [], stepAnswers });
    expect(facts).toEqual({
      today,
      hasData: false,
      daysSinceLastSession: null,
      sessionsLast14: 0,
      longestGapLast14: 14,
      activeDaysTotal: 0,
      minutesDoneLast14: 0,
      lessonsCompletedTotal: 0,
      lessonsCompletedArchived: 0,
      lessonsCompletedLast14: 0,
      currentCourse: null,
      planWeek: null,
      dailyMinutes: 25,
      lastCompleted: null,
    });
  });

  it("histórico parado há 12 dias", () => {
    const last = addDays(today, -12);
    const progress = markLessonDone(emptyProgress(), { courseId: "alfa", lessonId: "01-a" }, noon(last));
    const facts = buildProgressFacts({
      today,
      plan,
      courses,
      progress,
      history: { sessions: [day(addDays(today, -13)), day(last), day(addDays(today, -20))] },
      assessments: [],
      stepAnswers,
    });
    expect(facts).toMatchObject({
      hasData: true,
      daysSinceLastSession: 12,
      sessionsLast14: 2,
      longestGapLast14: 12,
      activeDaysTotal: 3,
      minutesDoneLast14: 30,
      lessonsCompletedTotal: 1,
      lessonsCompletedLast14: 1,
      currentCourse: { id: "alfa", title: "Curso alfa", done: 1, total: 4, idleDays: 12 },
      planWeek: { week: 2, total: 8 },
      dailyMinutes: 30,
      lastCompleted: { ref: { courseId: "alfa", lessonId: "01-a" }, title: "Aula 01-a", completedAt: noon(last) },
    });
  });

  it("histórico constante: estudou todos os dias da janela", () => {
    const sessions = Array.from({ length: 14 }, (_, i) => day(addDays(today, -i)));
    const facts = buildProgressFacts({ today, plan, courses, progress: emptyProgress(), history: { sessions }, assessments: [], stepAnswers });
    expect(facts).toMatchObject({ daysSinceLastSession: 0, sessionsLast14: 14, longestGapLast14: 0, minutesDoneLast14: 210 });
  });

  it("dia sem item concluído não conta como sessão", () => {
    const facts = buildProgressFacts({ today, plan: null, courses, progress: emptyProgress(), history: { sessions: [day(today, 0)] }, assessments: [], stepAnswers });
    expect(facts).toMatchObject({ hasData: true, daysSinceLastSession: null, sessionsLast14: 0, activeDaysTotal: 0 });
  });

  it("quem só respondeu um passo da aula já estudou", () => {
    const answered = { version: 1 as const, lessons: { "alfa/01-a": { um: { asked: "q", check: 1, at: { check: noon(addDays(today, -1)) } } } } };
    const facts = buildProgressFacts({ today, plan: null, courses, progress: emptyProgress(), history: { sessions: [] }, assessments: [], stepAnswers: answered });
    expect(facts).toMatchObject({ hasData: true, daysSinceLastSession: 1, sessionsLast14: 1, activeDaysTotal: 1, lessonsCompletedTotal: 0, minutesDoneLast14: 0 });
  });

  it("resposta a exercício ou revisão conta como estudo, sem inventar minutos", () => {
    const facts = buildProgressFacts({
      today,
      plan: null,
      courses,
      progress: emptyProgress(),
      history: { sessions: [day(addDays(today, -5))] },
      // Duas no mesmo dia e uma no dia já contado pela sessão.
      assessments: [{ answeredAt: noon(addDays(today, -2)) }, { answeredAt: noon(addDays(today, -2)) }, { answeredAt: noon(addDays(today, -5)) }],
      stepAnswers,
    });
    expect(facts).toMatchObject({ hasData: true, daysSinceLastSession: 2, sessionsLast14: 2, longestGapLast14: 8, activeDaysTotal: 2, minutesDoneLast14: 15 });
  });

  it("aula concluída fora da sessão e sem resposta também é dia com estudo, sem minutos", () => {
    const progress = markLessonDone(emptyProgress(), { courseId: "alfa", lessonId: "01-a" }, noon(addDays(today, -3)));
    const facts = buildProgressFacts({ today, plan: null, courses, progress, history: { sessions: [] }, assessments: [], stepAnswers });
    expect(facts).toMatchObject({ daysSinceLastSession: 3, sessionsLast14: 1, longestGapLast14: 10, activeDaysTotal: 1, minutesDoneLast14: 0 });
  });

  it("conta só aulas que existem no roteiro, com os estudos arquivados à parte", () => {
    const progress = ["alfa/01-a", "alfa/09-removida", "alfa/04-d", "beta/01-x", "sumido/01-a"].reduce(
      (acc, key) => markLessonDone(acc, { courseId: key.split("/")[0]!, lessonId: key.split("/")[1]! }, noon(today)),
      emptyProgress(),
    );
    const facts = buildProgressFacts({ today, plan: null, courses: [...courses, sampleSummary("beta", ["01-x"])], archived: new Set(["beta"]), progress, history: { sessions: [] }, assessments: [], stepAnswers });
    expect(facts).toMatchObject({ lessonsCompletedTotal: 1, lessonsCompletedLast14: 1, lessonsCompletedArchived: 1 });
  });

  it("usa o id da aula como título quando a aula não está nos cursos", () => {
    const progress = markLessonDone(emptyProgress(), { courseId: "beta", lessonId: "01-x" }, noon(today));
    const facts = buildProgressFacts({ today, plan: null, courses, progress, history: { sessions: [] }, assessments: [], stepAnswers });
    expect(facts.lastCompleted?.title).toBe("01-x");
    expect(facts.currentCourse).toBeNull();
  });
});
