import { describe, expect, it } from "vitest";
import { assessmentSchema } from "../assessment/assessment.schema.ts";
import type { AssessmentItemRef } from "../assessment/assessment.types.ts";
import { sampleSummary } from "../course/course.test-data.ts";
import { emptyProgress, markLessonDone } from "../progress/progress.rules.ts";
import { buildFallbackSession } from "../session/session.rules.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import { buildBoard } from "./board.rules.ts";

const todayDate = "2026-11-30";
const course = sampleSummary("alfa", ["01-a", "02-b", "03-c"], ["04-d"]);
const done01 = markLessonDone(emptyProgress(), { courseId: "alfa", lessonId: "01-a" }, "2026-11-28T12:00:00.000Z");

function savedItem(id: string, overrides: Partial<SavedItem> = {}): SavedItem {
  return { id, kind: "note", url: null, title: id, savedAt: "2026-11-29T10:00:00.000Z", courseId: null, status: "open", resolvedAt: null, ref: null, ...overrides };
}

let nextId = 0;
function graded(item: AssessmentItemRef, score: number, status: "corrigida" | "pendente" = "corrigida") {
  nextId += 1;
  return assessmentSchema.parse({
    id: `a${nextId}`,
    item,
    answer: { text: "" },
    answeredAt: "2026-11-30T10:00:00.000Z",
    elapsedMs: 1000,
    status,
    score: status === "corrigida" ? score : null,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: "2026-11-30T10:00:00.000Z",
  });
}
const card = (courseId: string, lessonId: string, cardId: string): AssessmentItemRef => ({ target: "card", courseId, lessonId, cardId });
const exercise = (courseId: string, lessonId: string): AssessmentItemRef => ({ target: "exercise", courseId, lessonId });

function sessionWith(lessonId: string, reviewLessonId: string | null = null, reviewCards = 1) {
  const meta = course.lessons.find((l) => l.id === lessonId)!;
  return buildFallbackSession({
    date: todayDate,
    nextLesson: { ref: { courseId: "alfa", lessonId }, meta, courseTitle: course.title },
    reviews: reviewLessonId
      ? [
          {
            id: `review-alfa-${reviewLessonId}`,
            kind: "review",
            title: "Revisão: Aula 01-a",
            minutes: 2,
            status: "pending",
            lessonRef: { courseId: "alfa", lessonId: reviewLessonId },
            cards: Array.from({ length: reviewCards }, (_, i) => ({ id: `check-${i}`, kind: "texto" as const, prompt: "q", status: "pending" as const })),
          },
        ]
      : [],
    reason: null,
  });
}

describe("buildBoard", () => {
  it("aula na sessão vai para week e não para todo", () => {
    const board = buildBoard({ courses: [course], progress: done01, today: sessionWith("02-b"), assessments: [], saved: [], todayDate });
    const { columns } = board.lanes[0]!;
    expect(columns.week.map((c) => [c.id, c.scheduledFor])).toEqual([["lesson:alfa/02-b", todayDate]]);
    expect(columns.todo.map((c) => c.id)).not.toContain("lesson:alfa/02-b");
  });

  it("aula escrita fora da sessão e planejada vão para todo, com kind planned", () => {
    const board = buildBoard({ courses: [course], progress: done01, today: sessionWith("02-b"), assessments: [], saved: [], todayDate });
    const todo = board.lanes[0]!.columns.todo;
    expect(todo.map((c) => [c.id, c.kind])).toEqual([["lesson:alfa/03-c", "lesson"], ["planned:alfa/04-d", "planned"]]);
    expect(todo[1]).toMatchObject({ lessonRef: null, minutes: null });
  });

  it("concluída vai para done, da mais recente para a mais antiga", () => {
    const progress = markLessonDone(done01, { courseId: "alfa", lessonId: "02-b" }, "2026-11-29T12:00:00.000Z");
    const board = buildBoard({ courses: [course], progress, today: null, assessments: [], saved: [], todayDate });
    expect(board.lanes[0]!.columns.done.map((c) => c.id)).toEqual(["lesson:alfa/02-b", "lesson:alfa/01-a"]);
    expect(board.lanes[0]).toMatchObject({ done: 2, total: 4, idleDays: 1, accuracy: null });
  });

  it("calcula pending e mantém saved vazio", () => {
    const board = buildBoard({ courses: [course], progress: done01, today: sessionWith("02-b", "01-a"), assessments: [], saved: [], todayDate });
    const lane = board.lanes[0]!;
    expect(lane.columns.week).toHaveLength(2);
    expect(lane.columns.week.find((c) => c.kind === "recall")).toMatchObject({ id: "recall:review-alfa-01-a", title: "Revisão · 1 cartão" });
    expect(lane.columns.todo).toHaveLength(2);
    expect(lane.columns.saved).toEqual([]);
    expect(board.pending).toBe(4);
  });

  it("título da revisão usa o plural com mais de um cartão", () => {
    const board = buildBoard({ courses: [course], progress: done01, today: sessionWith("02-b", "01-a", 2), assessments: [], saved: [], todayDate });
    expect(board.lanes[0]!.columns.week.find((c) => c.kind === "recall")).toMatchObject({ title: "Revisão · 2 cartões" });
  });

  it("itens concluídos da sessão não ficam em week", () => {
    const session = sessionWith("02-b");
    const finished = { ...session, items: session.items.map((i) => ({ ...i, status: "done" as const })) };
    const board = buildBoard({ courses: [course], progress: done01, today: finished, assessments: [], saved: [], todayDate });
    expect(board.lanes[0]!.columns.week).toEqual([]);
  });

  it("funciona sem sessão e sem cursos", () => {
    const board = buildBoard({ courses: [course], progress: emptyProgress(), today: null, assessments: [], saved: [], todayDate });
    expect(board.lanes[0]!.columns.week).toEqual([]);
    expect(board.lanes[0]!.columns.todo).toHaveLength(4);
    expect(board.lanes[0]!.idleDays).toBeNull();
    expect(board.pending).toBe(4);
    expect(buildBoard({ courses: [], progress: emptyProgress(), today: null, assessments: [], saved: [], todayDate })).toEqual({ pending: 0, inbox: [], lanes: [] });
  });

  it("resultado da aula concluída conta cartões e exercício pela última nota", () => {
    const assessments = [graded(card("alfa", "01-a", "a"), 90), graded(card("alfa", "01-a", "b"), 60), graded(exercise("alfa", "01-a"), 85)];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments, saved: [], todayDate });
    expect(board.lanes[0]!.columns.done[0]!.result).toEqual({ right: 2, total: 3, backToReview: false });
  });

  it("última nota do cartão substitui a anterior e marca volta para revisão", () => {
    const assessments = [graded(card("alfa", "01-a", "a"), 90), graded(card("alfa", "01-a", "a"), 30)];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments, saved: [], todayDate });
    expect(board.lanes[0]!.columns.done[0]!.result).toEqual({ right: 0, total: 1, backToReview: true });
  });

  it("ignora pendentes e outros cursos; sem corrigidas o resultado é null", () => {
    const assessments = [graded(card("alfa", "01-a", "a"), 0, "pendente"), graded(card("beta", "01-a", "a"), 10)];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments, saved: [], todayDate });
    expect(board.lanes[0]!.columns.done[0]!.result).toBeNull();
    expect(board.lanes[0]!.accuracy).toBeNull();
  });

  it("acerto da faixa é a média arredondada de todas as corrigidas do curso", () => {
    const assessments = [graded(card("alfa", "01-a", "a"), 90), graded(card("alfa", "01-a", "a"), 30), graded(exercise("alfa", "02-b"), 61)];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments, saved: [], todayDate });
    expect(board.lanes[0]!.accuracy).toBe(60);
  });

  it("cartões fora de done têm result null mesmo com avaliação", () => {
    const assessments = [graded(exercise("alfa", "02-b"), 90), graded(exercise("alfa", "03-c"), 90)];
    const board = buildBoard({ courses: [course], progress: done01, today: sessionWith("02-b"), assessments, saved: [], todayDate });
    const { columns } = board.lanes[0]!;
    expect([...columns.week, ...columns.todo].every((c) => c.result === null)).toBe(true);
  });

  it("guardado aberto com curso vai para a coluna saved, mais novo primeiro", () => {
    const saved = [
      savedItem("2026-11-28-a", { courseId: "alfa", savedAt: "2026-11-28T10:00:00.000Z" }),
      savedItem("2026-11-29-b", { courseId: "alfa", savedAt: "2026-11-29T10:00:00.000Z" }),
    ];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments: [], saved, todayDate });
    expect(board.lanes[0]!.columns.saved.map((c) => c.id)).toEqual(["saved:2026-11-29-b", "saved:2026-11-28-a"]);
    expect(board.lanes[0]!.columns.saved[0]).toMatchObject({ kind: "saved", minutes: null, saved: { id: "2026-11-29-b", kind: "note", url: null } });
    expect(board.inbox).toEqual([]);
  });

  it("guardado sem curso ou com curso inexistente vai para a inbox, mais novo primeiro", () => {
    const saved = [
      savedItem("2026-11-28-a", { savedAt: "2026-11-28T10:00:00.000Z" }),
      savedItem("2026-11-29-b", { courseId: "inexistente", savedAt: "2026-11-29T10:00:00.000Z" }),
    ];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments: [], saved, todayDate });
    expect(board.inbox.map((c) => c.id)).toEqual(["saved:2026-11-29-b", "saved:2026-11-28-a"]);
    expect(board.lanes[0]!.columns.saved).toEqual([]);
  });

  it("guardado resolvido ou descartado não aparece", () => {
    const resolvedAt = "2026-11-30T09:00:00.000Z";
    const saved = [
      savedItem("2026-11-28-a", { status: "discarded", resolvedAt }),
      savedItem("2026-11-28-b", { courseId: "alfa", status: "lesson", resolvedAt, ref: "cursos/alfa/01-a.md" }),
    ];
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments: [], saved, todayDate });
    expect(board.inbox).toEqual([]);
    expect(board.lanes[0]!.columns.saved).toEqual([]);
  });

  it("pending conta guardados abertos da faixa e da inbox", () => {
    const saved = [savedItem("2026-11-28-a", { courseId: "alfa" }), savedItem("2026-11-28-b")];
    const base = buildBoard({ courses: [course], progress: done01, today: null, assessments: [], saved: [], todayDate });
    const board = buildBoard({ courses: [course], progress: done01, today: null, assessments: [], saved, todayDate });
    expect(board.pending).toBe(base.pending + 2);
  });
});
