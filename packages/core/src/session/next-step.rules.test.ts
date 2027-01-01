import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import { sampleSummary } from "../course/course.test-data.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import { emptyReviewState, newReviewCard, reviewCardKey } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { Trail } from "../trail/trail.types.ts";
import { nextStep, shortStep } from "./next-step.rules.ts";
import { nextStepSchema, shortStepSchema } from "./next-step.schema.ts";
import type { NextStepInput } from "./next-step.types.ts";
import type { ReviewItem, SessionItem, TodaySession } from "./session.types.ts";

const now = new Date("2026-11-30T12:00:00.000Z");
const ref = (lessonId: string, courseId = "alfa"): LessonRef => ({ courseId, lessonId });
const done = (...keys: string[]): Progress => ({ version: 1, lessons: Object.fromEntries(keys.map((key) => [key, { completedAt: "2026-11-20T10:00:00.000Z" }])) });

function dueIn(days: number, ...cards: [LessonRef, string, "selecao" | "texto"][]): ReviewState["cards"] {
  const at = new Date(now.getTime() + days * 86_400_000);
  return Object.fromEntries(cards.map(([lessonRef, id, kind]) => [reviewCardKey(lessonRef, id), newReviewCard(kind, at)]));
}

const reviewState = (...groups: ReviewState["cards"][]): ReviewState => ({ version: 1, cards: Object.assign({}, ...groups) as ReviewState["cards"] });

function reviewItem(lessonRef: LessonRef, cards: ("pending" | "answered")[], status: ReviewItem["status"] = "pending"): ReviewItem {
  return {
    id: `review-${lessonRef.courseId}-${lessonRef.lessonId}`,
    kind: "review",
    title: "Revisão",
    minutes: cards.length * 2,
    status,
    lessonRef,
    cards: cards.map((cardStatus, n) => ({ id: `c${n + 1}`, kind: "texto", prompt: "?", status: cardStatus })),
  };
}

const session = (...items: SessionItem[]): TodaySession => ({
  version: 1,
  date: "2026-11-30",
  source: "fallback",
  rationale: "",
  notice: null,
  generation: { state: "skipped", attemptedAt: null, finishedAt: null, errorKind: null },
  items,
});

const exercise = (lessonRef: LessonRef): Assessment => ({
  id: "a1",
  item: { target: "exercise", ...lessonRef },
  answer: { text: "resposta" },
  answeredAt: "2026-11-30T11:00:00.000Z",
  elapsedMs: null,
  status: "pendente",
  score: null,
  option: null,
  criteria: [],
  gradedBy: null,
  gradedAt: null,
});

function run(input: Partial<NextStepInput>) {
  const result = nextStep({ now, session: null, reviewState: emptyReviewState(), focus: null, progress: done(), assessments: [], ...input });
  expect(nextStepSchema.parse(result)).toEqual(result);
  return result;
}

const focus = (lessons: string[], planned: string[] = [], trail: Trail | null = null) => ({ course: sampleSummary("alfa", lessons, planned), trail });

describe("nextStep", () => {
  it("1. continua a revisão já começada antes de qualquer outra coisa", () => {
    const { now: step, then } = run({
      session: session(reviewItem(ref("01-a"), ["answered", "pending", "pending"]), reviewItem(ref("09-z", "beta"), ["pending"]), reviewItem(ref("08-y"), ["pending"], "skipped")),
      focus: focus(["01-a", "02-b"]),
      progress: done("alfa/01-a"),
    });
    expect(step).toEqual({
      kind: "continue_review",
      lessons: [{ lessonRef: ref("01-a"), cards: 2 }, { lessonRef: ref("09-z", "beta"), cards: 1 }],
      minutes: 6,
      reason: { code: "review_started", answered: 1, total: 4 },
    });
    expect(then?.kind).toBe("start_lesson");
  });

  it("1. continua a aula com exercício enviado e não concluída, na frente dos cartões vencidos", () => {
    const { now: step, then } = run({
      focus: focus(["01-a", "02-b", "03-c"]),
      progress: done("alfa/01-a"),
      assessments: [exercise(ref("01-a")), exercise(ref("02-b"))],
      reviewState: reviewState(dueIn(-1, [ref("01-a"), "check", "texto"])),
    });
    expect(step).toEqual({ kind: "continue_lesson", lessonRef: ref("02-b"), title: "Aula 02-b", courseTitle: "Curso alfa", minutes: 15, reason: { code: "lesson_started", done: 1, total: 3 } });
    expect(then?.kind).toBe("review");
  });

  it("1. aula começada fora do foco não toma o lugar do foco", () => {
    expect(run({ focus: focus(["01-a"]), assessments: [exercise(ref("01-x", "beta"))] }).now).toMatchObject({ kind: "start_lesson", lessonRef: ref("01-a") });
  });

  it("depois da aula começada vem a seguinte, nunca a mesma", () => {
    expect(run({ focus: focus(["01-a", "02-b"]), assessments: [exercise(ref("01-a"))] }).then).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b") });
  });

  it("2. revisa os cartões vencidos antes da aula nova", () => {
    const { now: step, then } = run({
      focus: focus(["01-a", "02-b"]),
      progress: done("alfa/01-a"),
      reviewState: reviewState(dueIn(-1, [ref("01-a"), "um", "selecao"], [ref("01-a"), "dois", "texto"]), dueIn(5, [ref("01-a"), "longe", "texto"])),
    });
    expect(step).toEqual({
      kind: "review",
      lessons: [{ lessonRef: ref("01-a"), cards: 2 }],
      minutes: 3,
      reason: { code: "cards_due", due: 2, early: 0, requiredByNext: 0 },
    });
    expect(then).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b") });
  });

  it("2. com a sessão de hoje montada, conta só os cartões que dá para responder hoje", () => {
    const cards = dueIn(-1, [ref("01-a"), "c1", "texto"], [ref("02-b"), "novo", "texto"]);
    const early = dueIn(1, [ref("01-a"), "c2", "texto"]);
    const input = { focus: focus(["01-a", "02-b", "03-c"]), progress: done("alfa/01-a", "alfa/02-b"), reviewState: reviewState(cards, early) };
    expect(run({ ...input, session: session(reviewItem(ref("01-a"), ["pending", "pending"])) }).now).toMatchObject({
      kind: "review",
      lessons: [{ lessonRef: ref("01-a"), cards: 2 }],
      reason: { due: 1, early: 1 },
    });
    expect(run({ ...input, session: session(reviewItem(ref("01-a"), ["answered", "answered"], "done")) }).now.kind).toBe("start_lesson");
  });

  it("2. cartão da sessão que vence ainda hoje, mais tarde, já conta", () => {
    const { now: step } = run({
      focus: focus(["01-a", "02-b"]),
      progress: done("alfa/01-a"),
      reviewState: reviewState(dueIn(1 / 24, [ref("01-a"), "c1", "texto"])),
      session: session(reviewItem(ref("01-a"), ["pending"])),
    });
    expect(step).toMatchObject({ kind: "review", reason: { due: 1, early: 0 } });
  });

  it("2. diz quantos cartões são base da próxima aula", () => {
    const node = (id: string, requires: string[] = []) => ({ id, label: id, state: "liberado" as const, requires, lessonOnly: false });
    const unit = (lessonId: string, ...nodes: ReturnType<typeof node>[]) => ({ lessonId, title: lessonId, written: true, nodes });
    const trail: Trail = { courseId: "alfa", title: "Curso alfa", mapped: "full", units: [unit("01-a", node("base")), unit("02-b", node("outro")), unit("03-c", node("alvo", ["base"]))], next: null };
    const { now: step } = run({
      focus: focus(["01-a", "02-b", "03-c"], [], trail),
      progress: done("alfa/01-a", "alfa/02-b"),
      reviewState: reviewState(dueIn(-1, [ref("01-a"), "um", "texto"], [ref("02-b"), "dois", "texto"])),
    });
    expect(step.reason).toEqual({ code: "cards_due", due: 2, early: 0, requiredByNext: 1 });
  });

  it("3. começa a próxima aula escrita do foco", () => {
    const { now: step, then } = run({ focus: focus(["01-a", "02-b"], ["03-c"]), progress: done("alfa/01-a") });
    expect(step).toEqual({ kind: "start_lesson", lessonRef: ref("02-b"), title: "Aula 02-b", courseTitle: "Curso alfa", minutes: 15, reason: { code: "next_lesson", done: 1, total: 3 } });
    expect(then).toMatchObject({ kind: "prepare_lesson", lessonRef: ref("03-c") });
  });

  it("4. prepara a próxima aula quando ela só está planejada", () => {
    const { now: step, then } = run({ focus: focus(["01-a"], ["02-b", "03-c"]), progress: done("alfa/01-a") });
    expect(step).toEqual({ kind: "prepare_lesson", lessonRef: ref("02-b"), title: "Planejada 02-b", courseTitle: "Curso alfa", minutes: null, reason: { code: "lesson_not_written", done: 1, total: 3 } });
    expect(then).toBeNull();
  });

  it("5. escolhe o rumo sem foco", () => {
    expect(run({})).toEqual({ now: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } }, then: null });
  });

  it("5. escolhe o rumo com o curso terminado, depois dos cartões vencidos", () => {
    const finished = { focus: focus(["01-a"]), progress: done("alfa/01-a") };
    const choose = { kind: "choose_direction", minutes: null, reason: { code: "course_finished", done: 1, total: 1 } };
    expect(run(finished)).toEqual({ now: choose, then: null });
    const withCards = run({ ...finished, reviewState: reviewState(dueIn(0, [ref("01-a"), "check", "texto"])) });
    expect(withCards.now.kind).toBe("review");
    expect(withCards.then).toEqual(choose);
  });
});

describe("shortStep", () => {
  function short(minutes: number, input: Partial<NextStepInput>) {
    const result = shortStep({ now, session: null, reviewState: emptyReviewState(), focus: null, progress: done(), assessments: [], ...input }, minutes);
    expect(shortStepSchema.parse(result)).toEqual(result);
    return result;
  }
  const due = reviewState(dueIn(-1, ...["c1", "c2", "c3", "c4"].map((id): [LessonRef, string, "texto"] => [ref("01-a"), id, "texto"]), [ref("02-b"), "c1", "texto"], [ref("02-b"), "c2", "texto"]));
  const today = session(reviewItem(ref("01-a"), ["pending", "pending", "pending", "pending"]), reviewItem(ref("02-b"), ["pending", "pending"]));

  it("traz, na ordem da sessão, os cartões que cabem e quantos sobram", () => {
    expect(short(10, { session: today, reviewState: due })).toEqual({
      kind: "review",
      minutes: 10,
      cards: [...["c1", "c2", "c3", "c4"].map((cardId) => ({ lessonRef: ref("01-a"), cardId })), { lessonRef: ref("02-b"), cardId: "c1" }],
      remaining: 1,
    });
  });

  it("traz ao menos um cartão e só os que faltam", () => {
    const started = session(reviewItem(ref("01-a"), ["answered", "pending", "pending"]));
    expect(short(1, { session: started, reviewState: due })).toEqual({ kind: "review", minutes: 2, cards: [{ lessonRef: ref("01-a"), cardId: "c2" }], remaining: 1 });
  });

  it("a revisão vem antes até da aula começada", () => {
    expect(short(10, { session: today, reviewState: due, focus: focus(["03-c"]), assessments: [exercise(ref("03-c"))] }).kind).toBe("review");
  });

  it("sem cartões, é a própria aula; sem aula, escolher o rumo", () => {
    expect(short(10, { focus: focus(["01-a", "02-b"]) })).toMatchObject({ kind: "start_lesson", lessonRef: ref("01-a"), minutes: 15 });
    expect(short(10, { focus: focus([], ["01-a"]) })).toMatchObject({ kind: "prepare_lesson", lessonRef: ref("01-a") });
    expect(short(10, {})).toMatchObject({ kind: "choose_direction", reason: { code: "no_focus" } });
  });

  it("cartões só antecipados não tomam o lugar da aula", () => {
    const early = reviewState(dueIn(2, [ref("01-a"), "c1", "texto"]));
    expect(short(10, { session: session(reviewItem(ref("01-a"), ["pending"])), reviewState: early, focus: focus(["02-b"]) }).kind).toBe("start_lesson");
  });
});
