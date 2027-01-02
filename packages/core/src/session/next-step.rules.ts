import { exerciseAssessment, lastCardAssessment } from "../assessment/assessment.rules.ts";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import { courseProgress, lastCourseActivity } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import { CARD_MINUTES, MAX_REVIEW_CARDS, dueCards, parseReviewCardKey, reviewCardKey } from "../review/review.rules.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import type { ReviewCard } from "../review/review.types.ts";
import { toLocalDate } from "../shared/date.rules.ts";
import type { Trail } from "../trail/trail.types.ts";
import type { NextStep, NextStepInput, NextStepItem, ShortStep } from "./next-step.types.ts";
import type { TodaySession } from "./session.types.ts";

type ReviewInput = Pick<NextStepInput, "now" | "session" | "reviewState" | "fragile">;
type OpenCard = { ref: LessonRef; cardId: string; kind: ReviewCard["kind"]; due: boolean };

/** Com a sessão de hoje montada, só os cartões dela podem ser respondidos hoje; sem ela, valem os vencidos e os de passo frágil que ela vai trazer. */
export function openCards({ now, session, reviewState, fragile }: ReviewInput): OpenCard[] {
  // Vence por dia local, como em `dueCards`: o cartão respondido à noite não some da manhã.
  const today = toLocalDate(now);
  const isDue = (card: ReviewCard | undefined) => card !== undefined && toLocalDate(new Date(card.fsrs.due)) <= today;
  if (session === null) {
    return dueCards(reviewState, now, new Set(), MAX_REVIEW_CARDS, fragile.map(lessonRefKey)).map((key) => {
      const { courseId, lessonId, cardId } = parseReviewCardKey(key);
      return { ref: { courseId, lessonId }, cardId, kind: reviewState.cards[key]!.kind, due: isDue(reviewState.cards[key]) };
    });
  }
  return session.items.flatMap((item) => {
    if (item.kind !== "review" || item.status !== "pending") return [];
    return item.cards
      .filter((card) => card.status === "pending")
      .map((card) => ({ ref: item.lessonRef, cardId: card.id, kind: card.kind, due: isDue(reviewState.cards[reviewCardKey(item.lessonRef, card.id)]) }));
  });
}

function answeredToday(session: TodaySession | null): { answered: number; total: number } {
  const cards = (session?.items ?? []).flatMap((item) => (item.kind === "review" && item.status !== "skipped" ? item.cards : []));
  return { answered: cards.filter((card) => card.status === "answered").length, total: cards.length };
}

function fragilePart(cards: OpenCard[], fragile: NextStepInput["fragile"]): string | null {
  const lessons = new Set(cards.map(({ ref }) => lessonRefKey(ref)));
  return fragile.find((step) => lessons.has(lessonRefKey(step)))?.step.title ?? null;
}

/** Os cartões da revisão que o próximo passo propõe hoje; nenhum quando os que faltam são só antecipados, sem passo frágil, e ela não começou. */
export function reviewCards(input: ReviewInput): OpenCard[] {
  const cards = openCards(input);
  return answeredToday(input.session).answered > 0 || cards.some((card) => card.due || fragilePart([card], input.fragile) !== null) ? cards : [];
}

/** Respostas das aulas em revisão em que o aluno tinha certeza e errou, e que nada respondido depois corrigiu. */
function countSureWrong(cards: OpenCard[], assessments: Assessment[]): number {
  const sureWrong = (a: Assessment | undefined): boolean => a?.status === "corrigida" && a.score !== null && a.score < REVIEW_SCORE.partial && a.answer.confidence === "certeza";
  const lessons = new Map(cards.map(({ ref }) => [lessonRefKey(ref), ref]));
  const exercises = [...lessons.values()].filter((ref) => {
    const exercise = exerciseAssessment(assessments, ref);
    return sureWrong(exercise) && !assessments.some((a) => a.item.target === "card" && lessonRefKey(a.item) === lessonRefKey(ref) && Date.parse(a.answeredAt) > Date.parse(exercise!.answeredAt));
  });
  return exercises.length + cards.filter(({ ref, cardId }) => sureWrong(lastCardAssessment(assessments, ref, cardId))).length;
}

/** Aulas donas dos conceitos que a aula exige, segundo a trilha. */
function requiredLessonKeys(trail: Trail | null, lessonId: string | undefined): Set<string> {
  if (trail === null) return new Set();
  const requires = new Set(trail.units.find((unit) => unit.lessonId === lessonId)?.nodes.flatMap((node) => node.requires));
  const owners = trail.units.filter((unit) => unit.lessonId !== lessonId && unit.nodes.some((node) => requires.has(node.id)));
  return new Set(owners.map((unit) => lessonRefKey({ courseId: trail.courseId, lessonId: unit.lessonId })));
}

function reviewStep(input: NextStepInput, nextLessonId: string | undefined): Extract<NextStepItem, { kind: "continue_review" | "review" }> | null {
  const cards = reviewCards(input);
  if (cards.length === 0) return null;

  const byLesson = new Map<string, { lessonRef: LessonRef; cards: number }>();
  for (const { ref } of cards) {
    const key = lessonRefKey(ref);
    byLesson.set(key, { lessonRef: ref, cards: (byLesson.get(key)?.cards ?? 0) + 1 });
  }
  const step = { lessons: [...byLesson.values()], minutes: cards.reduce((sum, card) => sum + CARD_MINUTES[card.kind], 0) };

  const today = answeredToday(input.session);
  if (today.answered > 0) return { kind: "continue_review", ...step, reason: { code: "review_started", ...today } };

  const due = cards.filter((card) => card.due).length;
  const required = requiredLessonKeys(input.focus?.trail ?? null, nextLessonId);
  const requiredByNext = cards.filter((card) => required.has(lessonRefKey(card.ref))).length;
  return { kind: "review", ...step, reason: { code: "cards_due", due, early: cards.length - due, requiredByNext, sureWrong: countSureWrong(cards, input.assessments), fragilePart: fragilePart(cards, input.fragile) } };
}

type LessonStep = Extract<NextStepItem, { kind: "continue_lesson" | "start_lesson" | "prepare_lesson" }>;

/** O que falta no curso em foco: a aula começada, as outras escritas e, por fim, a primeira só planejada. */
function lessonSteps({ focus, progress, assessments }: Pick<NextStepInput, "focus" | "progress" | "assessments">): LessonStep[] {
  if (focus === null) return [];
  const { course } = focus;
  const count = courseProgress(course, progress);
  const pending = course.lessons
    .map((lesson) => ({ lessonRef: { courseId: course.id, lessonId: lesson.id }, title: lesson.title, courseTitle: course.title, minutes: lesson.minutes }))
    .filter(({ lessonRef }) => progress.lessons[lessonRefKey(lessonRef)] === undefined);
  const started = pending.find(({ lessonRef }) => exerciseAssessment(assessments, lessonRef) !== undefined);

  const steps: LessonStep[] = [];
  if (started) steps.push({ kind: "continue_lesson", ...started, reason: { code: "lesson_started", ...count } });
  for (const lesson of pending) {
    if (lesson !== started) steps.push({ kind: "start_lesson", ...lesson, reason: { code: "next_lesson", ...count } });
  }
  const planned = course.planned[0];
  if (planned) {
    steps.push({
      kind: "prepare_lesson",
      lessonRef: { courseId: course.id, lessonId: planned.id },
      title: planned.title,
      courseTitle: course.title,
      minutes: planned.minutes ?? null,
      reason: { code: "lesson_not_written", ...count },
    });
  }
  return steps;
}

/** A aula que o próximo passo sugere num curso, com ou sem foco; `null` quando não falta nenhuma. */
export function nextLesson(course: CourseSummary, progress: Progress, assessments: Assessment[]): { lessonId: string; title: string } | null {
  const step = lessonSteps({ focus: { course, trail: null }, progress, assessments })[0];
  return step === undefined ? null : { lessonId: step.lessonRef.lessonId, title: step.title };
}

/** Reler cada base fraca entra antes da aula nova; a que a revisão de hoje já cobre não entra. */
function withWeakBase({ focus, weakBase, otherBases }: NextStepInput, lessons: LessonStep[]): (LessonStep | Extract<NextStepItem, { kind: "revisit_lesson" }>)[] {
  const [before] = lessons;
  if (focus === null || before === undefined || before.kind === "continue_lesson") return lessons;
  const bases = (weakBase ? [weakBase, ...otherBases] : []).flatMap(({ action, lessonId, title, wrongAt, mistake }) =>
    action === "read" && wrongAt !== null
      ? [{ lessonRef: { courseId: focus.course.id, lessonId }, title, courseTitle: focus.course.title, reason: { code: "weak_base" as const, wrongAt, mistake } }]
      : [],
  );
  return [...bases.map((base, index) => ({ kind: "revisit_lesson" as const, ...base, minutes: null, others: bases.slice(index + 1), before })), ...lessons];
}

/** Com o foco terminado, o outro estudo já começado e com aula por fazer; entre vários, o de atividade mais recente. */
export function startedCourse(others: CourseSummary[], progress: Progress, assessments: Assessment[]): CourseSummary | null {
  const started = others.flatMap((course) => {
    const at = lastCourseActivity(course.id, undefined, progress, assessments);
    return at !== null && nextLesson(course, progress, assessments) !== null ? [{ course, at: Date.parse(at) }] : [];
  });
  return started.toSorted((a, b) => b.at - a.at)[0]?.course ?? null;
}

/** A aula de `startedCourse`. */
function otherStep({ other, progress, assessments }: NextStepInput): LessonStep | undefined {
  return other === null ? undefined : lessonSteps({ focus: { course: other, trail: null }, progress, assessments })[0];
}

function chooseDirection({ focus, progress }: NextStepInput): Extract<NextStepItem, { kind: "choose_direction" }> {
  return { kind: "choose_direction", minutes: null, reason: focus === null ? { code: "no_focus" } : { code: "course_finished", ...courseProgress(focus.course, progress) } };
}

/**
 * A única coisa a fazer agora e a que vem depois, sem IA. Ordem: continuar a revisão começada, fechar o teste da
 * direção que passou do prazo (leva segundos e pode mudar o resto), continuar a aula começada, revisar os cartões vencidos, reler a base em que o aluno errou, começar a próxima aula escrita do foco, preparar a próxima só
 * planejada, continuar outro estudo já começado, escolher o rumo.
 */
export function nextStep(input: NextStepInput): NextStep {
  const lessons = lessonSteps(input);
  const review = reviewStep(input, lessons[0]?.lessonRef.lessonId);

  const steps: NextStepItem[] = [...withWeakBase(input, lessons)];
  if (review) steps.splice(review.kind === "review" && lessons[0]?.kind === "continue_lesson" ? 1 : 0, 0, review);
  if (lessons.length === 0) {
    const other = otherStep(input);
    steps.push(...(other ? [other] : []), chooseDirection(input));
  }
  if (input.trial) steps.splice(review?.kind === "continue_review" ? 1 : 0, 0, { kind: "close_trial", minutes: null, trial: input.trial, reason: { code: "trial_ended" } });
  return { now: steps[0]!, then: steps[1] ?? null };
}

/** O passo para quem só tem `minutes`: os primeiros cartões de hoje que cabem, ao menos um, mesmo antecipados; sem cartões, a aula. */
export function shortStep(input: NextStepInput, minutes: number): ShortStep {
  const open = openCards(input);
  if (open.length === 0) return withWeakBase(input, lessonSteps(input))[0] ?? otherStep(input) ?? chooseDirection(input);

  const cards: { lessonRef: LessonRef; cardId: string }[] = [];
  let total = 0;
  for (const { ref, cardId, kind } of open) {
    if (cards.length > 0 && total + CARD_MINUTES[kind] > minutes) break;
    cards.push({ lessonRef: ref, cardId });
    total += CARD_MINUTES[kind];
  }
  return { kind: "review", minutes: total, cards, remaining: open.length - cards.length };
}
