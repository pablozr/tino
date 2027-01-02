import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Plan } from "../profile/profile.types.ts";
import { buildFallbackSession } from "../session/session.rules.ts";
import type { TodaySession } from "../session/session.types.ts";
import { summarizeSession } from "./history.rules.ts";
import { courseIdleDays, courseProgress, emptyProgress, lastCourseActivity, markLessonDone, planWeek, sessionDays, streakNote, studiedDates } from "./progress.rules.ts";
import { progressSchema } from "./progress.schema.ts";

const ref = { courseId: "alfa", lessonId: "01-a" };

describe("markLessonDone", () => {
  it("é idempotente e mantém a primeira data", () => {
    const first = markLessonDone(emptyProgress(), ref, "2026-11-20T10:00:00.000Z");
    const again = markLessonDone(first, ref, "2026-11-25T10:00:00.000Z");
    expect(again).toBe(first);
    expect(again.lessons["alfa/01-a"]?.completedAt).toBe("2026-11-20T10:00:00.000Z");
    expect(progressSchema.safeParse(first).success).toBe(true);
  });

  it("não altera o objeto original", () => {
    const base = emptyProgress();
    markLessonDone(base, ref, "2026-11-20T10:00:00.000Z");
    expect(base.lessons).toEqual({});
  });
});

describe("courseProgress e courseIdleDays", () => {
  const summary = sampleSummary("alfa", ["01-a", "02-b"], ["03-c"]);
  const p = markLessonDone(emptyProgress(), ref, new Date(2026, 10, 20, 12).toISOString());

  it("conta concluídas sobre o total do curso", () => {
    expect(courseProgress(summary, p)).toEqual({ done: 1, total: 3 });
  });

  it("conta dias parado, ou null sem atividade", () => {
    expect(courseIdleDays("alfa", p, "2026-11-30")).toBe(10);
    expect(courseIdleDays("beta", p, "2026-11-30")).toBeNull();
  });
});

describe("sessionDays e streakNote", () => {
  const today = "2026-11-30";
  const sessionOn = (date: string, done: boolean): TodaySession => {
    const s = buildFallbackSession({
      date,
      nextLesson: { ref, meta: sampleSummary("alfa", ["01-a"]).lessons[0]!, courseTitle: "Alfa" },
      reviews: [],
      reason: null,
    });
    return done ? { ...s, items: s.items.map((i) => ({ ...i, status: "done" as const })) } : s;
  };

  it("marca só os dias com item concluído, da mais antiga para hoje", () => {
    const sessions = [sessionOn("2026-11-30", true), sessionOn("2026-11-29", false), sessionOn("2026-11-17", true)];
    const days = sessionDays(sessions.map(summarizeSession), today);
    expect(days).toHaveLength(14);
    expect(days[13]).toBe(true);
    expect(days[12]).toBe(false);
    expect(days[0]).toBe(true);
    expect(days.filter(Boolean)).toHaveLength(2);
  });

  const week = (pattern: string): boolean[] => [...pattern].map((c) => c === "x");

  it("avisa quando os 3 ou mais dias antes de hoje estão vazios", () => {
    expect(streakNote(week("xxxxxxxxx....."))).toBe("Você está há 4 dias sem sessão.");
  });

  it("recebe de volta quem estudou hoje depois de 3 ou mais dias vazios", () => {
    expect(streakNote(week("xxxxxxxxxx...x"))).toBe("Você voltou hoje.");
    expect(streakNote(week("x............x"))).toBe("Você voltou hoje.");
  });

  it("não diz que voltou quem estudou hoje pela primeira vez na janela", () => {
    expect(streakNote(week(".............x"))).toBeNull();
  });

  it("não lembra uma pausa antiga de quem já voltou", () => {
    expect(streakNote(week("xx....xxxxxxxx"))).toBeNull();
  });

  it("devolve null sem buraco, com buraco curto ou sem histórico", () => {
    expect(streakNote(week("xxxxxxxxxxxxxx"))).toBeNull();
    expect(streakNote(week("xxxx..xxxxxxxx"))).toBeNull();
    expect(streakNote(week("xxxxxxxxxxxx.."))).toBeNull();
    expect(streakNote(week(".............."))).toBeNull();
  });
});

describe("studiedDates", () => {
  it("resposta a passo da aula conta pelo dia em que chegou, mesmo com a aula por concluir", () => {
    const at = (day: number, hour: number) => new Date(2026, 10, day, hour).toISOString();
    const stepAnswers = { version: 1 as const, lessons: { "alfa/01-a": { um: { asked: "q", check: 1, second: 2, at: { check: at(20, 23), second: at(21, 0) } }, dois: { asked: "q", prediction: 1, at: { prediction: at(21, 9) } } } } };
    expect(studiedDates({ sessions: [{ date: "2026-11-19", itemsDone: 0 }], assessments: [{ answeredAt: at(21, 10) }], progress: emptyProgress(), stepAnswers })).toEqual(["2026-11-21", "2026-11-20"]);
  });
});

describe("planWeek", () => {
  const plan = (extra: Partial<Plan>): Plan => ({ dailyMinutes: 25, body: "", ...extra });

  it("calcula a semana a partir de startedOn e limita ao total", () => {
    expect(planWeek(plan({ startedOn: "2026-11-23", weeks: 8 }), "2026-11-23")).toEqual({ week: 1, total: 8 });
    expect(planWeek(plan({ startedOn: "2026-11-23", weeks: 8 }), "2026-11-30")).toEqual({ week: 2, total: 8 });
    expect(planWeek(plan({ startedOn: "2026-01-01", weeks: 8 }), "2026-11-30")).toEqual({ week: 8, total: 8 });
    expect(planWeek(plan({ startedOn: "2026-12-10", weeks: 8 }), "2026-11-30")).toEqual({ week: 1, total: 8 });
  });

  it("devolve null sem startedOn ou weeks", () => {
    expect(planWeek(plan({ weeks: 8 }), "2026-11-30")).toBeNull();
    expect(planWeek(plan({ startedOn: "2026-11-23" }), "2026-11-30")).toBeNull();
  });
});

describe("lastCourseActivity", () => {
  const done = (at: string) => markLessonDone(emptyProgress(), ref, at);

  it("usa só a conversa ou só o progresso", () => {
    expect(lastCourseActivity("alfa", "2026-11-20T10:00:00.000Z", emptyProgress(), [])).toBe("2026-11-20T10:00:00.000Z");
    expect(lastCourseActivity("alfa", undefined, done("2026-11-21T10:00:00.000Z"), [])).toBe("2026-11-21T10:00:00.000Z");
  });

  it("com os dois, vence o mais recente", () => {
    expect(lastCourseActivity("alfa", "2026-11-20T10:00:00.000Z", done("2026-11-21T10:00:00.000Z"), [])).toBe("2026-11-21T10:00:00.000Z");
    expect(lastCourseActivity("alfa", "2026-11-22T10:00:00.000Z", done("2026-11-21T10:00:00.000Z"), [])).toBe("2026-11-22T10:00:00.000Z");
  });

  it("ignora aulas de outros estudos e devolve null sem atividade", () => {
    expect(lastCourseActivity("beta", undefined, done("2026-11-21T10:00:00.000Z"), [])).toBeNull();
  });

  it("conta a resposta a um cartão do estudo, e não a de outro", () => {
    const answered = (courseId: string, answeredAt: string) => ({ item: { target: "card", courseId, lessonId: "01-a", cardId: "c1" }, answeredAt }) as Assessment;
    const review = [answered("alfa", "2026-11-25T10:00:00.000Z"), answered("alfa", "2026-11-23T10:00:00.000Z"), answered("beta", "2026-11-28T10:00:00.000Z")];
    expect(lastCourseActivity("alfa", "2026-11-20T10:00:00.000Z", done("2026-11-21T10:00:00.000Z"), review)).toBe("2026-11-25T10:00:00.000Z");
    expect(lastCourseActivity("alfa", "2026-11-26T10:00:00.000Z", emptyProgress(), review)).toBe("2026-11-26T10:00:00.000Z");
  });
});
