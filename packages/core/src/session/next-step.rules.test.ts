import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Confidence } from "../calibration/calibration.types.ts";
import { sampleSummary } from "../course/course.test-data.ts";
import { sampleSteps } from "../lesson/lesson.test-data.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import { askedIn } from "../lesson/step-answers.schema.ts";
import type { FragileStep } from "../mistake/mistake.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { WeakBase } from "../mastery/evidence.types.ts";
import { emptyReviewState, newReviewCard, reviewCardKey } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { Trail } from "../trail/trail.types.ts";
import { nextStep, shortStep, startedCourse } from "./next-step.rules.ts";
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

const graded = (assessment: Assessment, score: number, confidence: Confidence): Assessment => ({ ...assessment, status: "corrigida", score, answer: { text: "r", confidence } });

const card = (cardId: string, score: number, confidence: Confidence, hour = 10): Assessment =>
  graded({ ...exercise(ref("01-a")), id: `${cardId}@${hour}`, item: { target: "card", ...ref("01-a"), cardId }, answeredAt: `2026-11-30T${hour}:00:00.000Z` }, score, confidence);

function run(input: Partial<NextStepInput>) {
  const result = nextStep({ now, session: null, reviewState: emptyReviewState(), fragile: [], focus: null, other: null, progress: done(), assessments: [], weakBase: null, otherBases: [], trial: null, ...input });
  expect(nextStepSchema.parse(result)).toEqual(result);
  return result;
}

const trial = { name: "2026-11-01-avaliar", revision: "r", title: "Avaliar", question: "Gosto disso?", goodSign: "Achei um problema.", endedOn: "2026-11-20", studied: 2, lessons: 1, total: 5 };

const weak = (action: WeakBase["action"]): WeakBase => ({
  lessonId: "01-a",
  title: "Aula 01-a",
  reason: "wrong_last",
  action,
  wrongAt: action === "read" ? "2026-11-29T10:00:00.000Z" : null,
  mistake: action === "read" ? "Troca causa e efeito" : null,
  dependents: 1,
});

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
      reason: { code: "cards_due", due: 2, early: 0, requiredByNext: 0, sureWrong: 0, fragilePart: null },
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

  it("o teste vencido vem antes da aula começada, da revisão vencida e da base fraca", () => {
    const due = reviewState(dueIn(-1, [ref("01-a"), "c1", "texto"]));
    const two = focus(["01-a", "02-b"]);
    expect(run({ trial, focus: two, assessments: [exercise(ref("01-a"))] })).toMatchObject({ now: { kind: "close_trial", trial }, then: { kind: "continue_lesson" } });
    expect(run({ trial, focus: two, progress: done("alfa/01-a"), reviewState: due })).toMatchObject({ now: { kind: "close_trial" }, then: { kind: "review" } });
    expect(run({ trial, focus: two, progress: done("alfa/01-a"), weakBase: weak("read") }).now).toMatchObject({ kind: "close_trial" });
    expect(run({ trial })).toMatchObject({ now: { kind: "close_trial" }, then: { kind: "choose_direction" } });
  });

  it("o teste vencido espera a revisão já começada", () => {
    const cards = reviewState(dueIn(-1, [ref("01-a"), "c1", "texto"], [ref("01-a"), "c2", "texto"]));
    expect(run({ trial, reviewState: cards, session: session(reviewItem(ref("01-a"), ["answered", "pending"])) })).toMatchObject({ now: { kind: "continue_review" }, then: { kind: "close_trial" } });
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
    expect(step.reason).toEqual({ code: "cards_due", due: 2, early: 0, requiredByNext: 1, sureWrong: 0, fragilePart: null });
  });

  describe("2. aula com uma parte para rever", () => {
    const [step, other] = sampleSteps().map((item, n): FragileStep => ({ ...ref("01-a"), step: item, answers: { check: 1, second: 1, asked: askedIn(item), at: {} }, at: `2026-11-2${9 - n}T10:00:00.000Z` }));
    const studied = { focus: focus(["01-a", "02-b"]), progress: done("alfa/01-a"), fragile: [step!, other!] };
    const early = reviewState(dueIn(6, [ref("01-a"), "c1", "texto"]));

    it("o cartão dela na sessão é proposto antes de vencer, e o motivo cita a parte mais recente", () => {
      const input = { ...studied, reviewState: early, session: session(reviewItem(ref("01-a"), ["pending"])) };
      const { now: first, then } = run(input);
      expect(first).toMatchObject({ kind: "review", lessons: [{ lessonRef: ref("01-a"), cards: 1 }], reason: { due: 0, early: 1, fragilePart: step!.step.title } });
      expect(then).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b") });
      expect(run({ ...input, fragile: [] }).now.kind).toBe("start_lesson");
    });

    it("depois de respondido, ou se só há parte para rever em outra aula, segue para a aula nova", () => {
      expect(run({ ...studied, reviewState: early, session: session(reviewItem(ref("01-a"), ["answered"], "done")) }).now.kind).toBe("start_lesson");
      const elsewhere = [{ ...step!, lessonId: "09-z" }];
      expect(run({ ...studied, fragile: elsewhere, reviewState: early, session: session(reviewItem(ref("01-a"), ["pending"])) }).now.kind).toBe("start_lesson");
    });
  });

  describe("2. base em que o aluno errou", () => {
    const studied = { focus: focus(["01-a", "02-b"], ["03-c"]), progress: done("alfa/01-a") };

    it("reler vem antes da aula nova, com o erro e a saída para ela", () => {
      const { now: step, then } = run({ ...studied, weakBase: weak("read") });
      expect(step).toMatchObject({
        kind: "revisit_lesson",
        lessonRef: ref("01-a"),
        reason: { code: "weak_base", wrongAt: "2026-11-29T10:00:00.000Z", mistake: "Troca causa e efeito" },
        before: { kind: "start_lesson", lessonRef: ref("02-b") },
      });
      expect(then).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b") });
    });

    it("com duas bases, a segunda vem depois da primeira e as duas guardam a saída", () => {
      const { now: step, then } = run({ ...studied, weakBase: weak("read"), otherBases: [{ ...weak("read"), lessonId: "00-z", title: "Aula 00-z" }] });
      expect(step).toMatchObject({ kind: "revisit_lesson", lessonRef: ref("01-a"), others: [{ lessonRef: ref("00-z"), title: "Aula 00-z" }], before: { lessonRef: ref("02-b") } });
      expect(then).toMatchObject({ kind: "revisit_lesson", lessonRef: ref("00-z"), others: [], before: { lessonRef: ref("02-b") } });
    });

    it("a saída também leva à aula só planejada", () => {
      const { now: step } = run({ focus: focus(["01-a"], ["02-b"]), progress: done("alfa/01-a"), weakBase: weak("read") });
      expect(step).toMatchObject({ kind: "revisit_lesson", before: { kind: "prepare_lesson", lessonRef: ref("02-b") } });
    });

    it("revisão vencida de outra aula vem antes de reler", () => {
      const { now: step, then } = run({ ...studied, weakBase: weak("read"), reviewState: reviewState(dueIn(-1, [ref("09-z", "beta"), "c1", "texto"])) });
      expect([step.kind, then?.kind]).toEqual(["review", "revisit_lesson"]);
    });

    it("base que a revisão de hoje já cobre não pede para reler", () => {
      const { now: step, then } = run({ ...studied, weakBase: weak("review"), reviewState: reviewState(dueIn(-1, [ref("01-a"), "c1", "texto"])) });
      expect([step.kind, then?.kind]).toEqual(["review", "start_lesson"]);
    });
  });

  it.each([
    { name: "cartão errado com certeza", answers: [card("c1", 0, "certeza")], expected: 1 },
    { name: "cartão errado com dúvida", answers: [card("c1", 0, "acho")], expected: 0 },
    { name: "cartão que acertou depois", answers: [card("c1", 0, "certeza"), card("c1", 100, "certeza", 11)], expected: 0 },
    { name: "cartão que não está na revisão", answers: [card("fora", 0, "certeza")], expected: 0 },
    { name: "exercício da aula, sem resposta depois", answers: [graded(exercise(ref("01-a")), 0, "certeza")], expected: 1 },
    { name: "exercício e cartão da mesma aula", answers: [graded(exercise(ref("01-a")), 0, "certeza"), card("c1", 0, "certeza", 12)], expected: 1 },
    { name: "resposta sem nota", answers: [{ ...card("c1", 0, "certeza"), status: "pendente" as const, score: null }], expected: 0 },
  ])("2. conta as respostas em que tinha certeza e errou: $name", ({ answers, expected }) => {
    const { now: step } = run({ assessments: answers, reviewState: reviewState(dueIn(-1, [ref("01-a"), "c1", "texto"], [ref("01-a"), "c2", "texto"])) });
    expect(step).toMatchObject({ kind: "review", reason: { sureWrong: expected } });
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

  it("com o curso terminado e outro já começado, continua o outro antes de escolher o rumo", () => {
    const finished = { focus: focus(["01-a"]), progress: done("alfa/01-a", "beta/01-a"), other: sampleSummary("beta", ["01-a", "02-b", "03-c"]) };
    const { now: step, then } = run(finished);
    expect(step).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b", "beta"), courseTitle: "Curso beta", reason: { code: "next_lesson", done: 1, total: 3 } });
    expect(then).toMatchObject({ kind: "choose_direction", reason: { code: "course_finished" } });
  });
});

describe("startedCourse", () => {
  const courses = ["beta", "gama", "delta"].map((id) => sampleSummary(id, ["01-a", "02-b"]));
  const completed = (at: Record<string, string>): Progress => ({ version: 1, lessons: Object.fromEntries(Object.entries(at).map(([key, completedAt]) => [key, { completedAt }])) });

  it("escolhe o de atividade mais recente, contando respostas", () => {
    const progress = completed({ "beta/01-a": "2026-11-10T10:00:00.000Z", "gama/01-a": "2026-11-20T10:00:00.000Z" });
    expect(startedCourse(courses, progress, [])?.id).toBe("gama");
    expect(startedCourse(courses, progress, [exercise(ref("02-b", "beta"))])?.id).toBe("beta");
  });

  it("ignora o que não começou e o que já terminou", () => {
    expect(startedCourse(courses, done(), [])).toBeNull();
    expect(startedCourse(courses, done("beta/01-a", "beta/02-b"), [])).toBeNull();
  });
});

describe("shortStep", () => {
  function short(minutes: number, input: Partial<NextStepInput>) {
    const result = shortStep({ now, session: null, reviewState: emptyReviewState(), fragile: [], focus: null, other: null, progress: done(), assessments: [], weakBase: null, otherBases: [], trial: null, ...input }, minutes);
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
    expect(short(10, { focus: focus(["01-a"]), progress: done("alfa/01-a", "beta/01-a"), other: sampleSummary("beta", ["01-a", "02-b"]) })).toMatchObject({ kind: "start_lesson", lessonRef: ref("02-b", "beta") });
  });

  it("oferece os cartões só antecipados, que o próximo passo não cobra", () => {
    const input = { session: session(reviewItem(ref("01-a"), ["pending"])), reviewState: reviewState(dueIn(2, [ref("01-a"), "c1", "texto"])), focus: focus(["02-b"]) };
    expect(short(10, input)).toEqual({ kind: "review", minutes: 2, cards: [{ lessonRef: ref("01-a"), cardId: "c1" }], remaining: 0 });
    expect(run(input).now.kind).toBe("start_lesson");
  });

  it("o teste vencido não toma o passo de quem só tem 10 minutos", () => {
    expect(short(10, { focus: focus(["01-a"]), trial })).toEqual(short(10, { focus: focus(["01-a"]) }));
  });

  it("sem cartões, a base em que o aluno errou também vem antes da aula nova", () => {
    const input = { focus: focus(["01-a", "02-b"]), progress: done("alfa/01-a"), weakBase: weak("read") };
    expect(short(10, input)).toMatchObject({ kind: "revisit_lesson", lessonRef: ref("01-a"), before: { kind: "start_lesson", lessonRef: ref("02-b") } });
  });
});
