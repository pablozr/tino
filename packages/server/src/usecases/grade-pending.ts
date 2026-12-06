import { applyRating, assessmentMistake, combineScore, declaredMistakes, exerciseGradeItem, lessonCards, lessonRefKey, ratingFor, reviewCardKey, scoreFromCriteria, seedCards } from "@tino/core";
import type { Assessment, GradeItem, GraderPort, Lesson, VaultPort } from "@tino/core";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";
import { readOutlineLessons } from "./read-outline-lessons.ts";

const BATCH_SIZE = 20;

/**
 * Corrige em lote as avaliações pendentes (exercícios e cartões, inclusive as antigas que falharam). Cada item é validado sozinho:
 * o inválido continua pendente. Sem corretor (auth, rede, limite) nada muda. A chamada ao corretor fica fora da fila de escrita
 * para não travar as respostas; o resultado é aplicado dentro dela, relendo cada avaliação, e só às que ainda estão pendentes.
 */
export function createGradePending(deps: {
  vault: VaultPort;
  grader: GraderPort;
  now: () => Date;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
}): () => Promise<void> {
  const { vault, grader, now, serialize } = deps;
  let inflight: Promise<void> | null = null;

  async function run(): Promise<void> {
    const pending = (await vault.listAssessments()).filter((a) => a.status === "pendente").slice(0, BATCH_SIZE);
    const lessons = new Map<string, Lesson>();
    const items: GradeItem[] = [];
    for (const a of pending) {
      const ref = { courseId: a.item.courseId, lessonId: a.item.lessonId };
      const lesson = lessons.get(lessonRefKey(ref)) ?? (await vault.readLesson(ref).then((r) => (r.ok ? r.value : undefined)));
      if (lesson === undefined) continue;
      lessons.set(lessonRefKey(ref), lesson);
      if (a.item.target === "exercise") {
        items.push(exerciseGradeItem(lesson, a));
        continue;
      }
      const { cardId } = a.item;
      const card = lessonCards(lesson).find((c) => c.id === cardId);
      if (card !== undefined) items.push({ id: a.id, prompt: card.prompt, criteria: card.rubric.criteria, answer: a.answer.text });
    }
    if (items.length === 0) return;

    const courseLessons: Lesson[] = [];
    for (const courseId of new Set(pending.map((a) => a.item.courseId))) {
      const course = await vault.readCourse(courseId);
      if (course.ok) courseLessons.push(...(await readOutlineLessons(vault, course.value)).values());
    }
    const graded = await grader.grade({ items, knownMistakes: declaredMistakes(courseLessons) });
    if (!graded.ok) return;
    const { model, runId } = graded.value;
    const results = graded.value.results.flatMap((r) => (r.status === "graded" ? [r] : []));

    await serialize(async () => {
      const current = new Map((await vault.listAssessments()).map((a) => [a.id, a]));
      let state = await vault.readReviewState();
      let changed = false;
      for (const result of results) {
        const a = current.get(result.id);
        const lesson = a === undefined ? undefined : lessons.get(lessonRefKey({ courseId: a.item.courseId, lessonId: a.item.lessonId }));
        if (a === undefined || a.status !== "pendente" || lesson === undefined) continue;
        const at = now();
        const score = combineScore(a.option?.correct ?? null, scoreFromCriteria(result.criteria));
        const { item } = a;
        const misconceptions =
          item.target === "exercise" ? lesson.exercise.rubric.misconceptions : lessonCards(lesson).find((c) => c.id === item.cardId)?.rubric.misconceptions;
        const corrected: Assessment = {
          ...a,
          status: "corrigida",
          score,
          mistake: assessmentMistake({ misconceptions, chosen: a.answer.option, graded: result.mistake, score }),
          criteria: result.criteria,
          gradedBy: { by: "grader", model, runId },
          gradedAt: at.toISOString(),
          ...(item.target === "exercise" && result.reasoning !== null ? { followUp: result.reasoning } : {}),
        };
        await vault.saveAssessment(corrected);

        if (a.item.target === "exercise") {
          state = seedCards(state, lesson, a.item.courseId, score, at, a.answer.confidence);
        } else {
          const key = reviewCardKey(a.item, a.item.cardId);
          const card = state.cards[key];
          if (card !== undefined) {
            const rating = ratingFor({ score, kind: card.kind, elapsedMs: a.elapsedMs, confidence: a.answer.confidence });
            state = { ...state, cards: { ...state.cards, [key]: applyRating(card, rating, at, a.id) } };
          }
        }
        changed = true;
      }
      if (changed) {
        await vault.writeReviewState(state);
        await refreshProfileAssessments(vault, now());
      }
    });
  }

  return () => {
    inflight ??= run().finally(() => {
      inflight = null;
    });
    return inflight;
  };
}
