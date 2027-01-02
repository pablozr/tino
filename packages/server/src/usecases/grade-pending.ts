import { applyAssessment, assessmentMistake, cardQuestion, combineScore, declaredMistakes, exerciseGradeItem, lessonCards, lessonRefKey, reviewCardKey, scoreFromCriteria, seedCards } from "@tino/core";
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
  // Quantas vezes cada avaliação voltou inválida. Quem falhou vai para o fim da fila e não prende as vagas do lote.
  // Em memória basta: reiniciar o app só custa uma nova tentativa.
  const invalidTimes = new Map<string, number>();
  const countInvalid = ({ id }: { id: string }) => invalidTimes.set(id, (invalidTimes.get(id) ?? 0) + 1);

  async function run(): Promise<void> {
    const pending = (await vault.listAssessments())
      .filter((a) => a.status === "pendente")
      .sort((a, b) => (invalidTimes.get(a.id) ?? 0) - (invalidTimes.get(b.id) ?? 0));
    const lessons = new Map<string, Lesson | null>();
    const items: GradeItem[] = [];
    const courseIds = new Set<string>();
    // O corte vale sobre os itens aproveitáveis: uma avaliação sem aula ou sem cartão não ocupa vaga.
    for (const a of pending) {
      if (items.length === BATCH_SIZE) break;
      const ref = { courseId: a.item.courseId, lessonId: a.item.lessonId };
      let lesson = lessons.get(lessonRefKey(ref));
      if (lesson === undefined) {
        const found = await vault.readLesson(ref);
        lesson = found.ok ? found.value : null;
        lessons.set(lessonRefKey(ref), lesson);
      }
      if (lesson === null) continue;
      if (a.item.target === "exercise") {
        items.push(exerciseGradeItem(lesson, a));
      } else {
        const { cardId } = a.item;
        const card = lessonCards(lesson).find((c) => c.id === cardId);
        const question = card && cardQuestion(card, a.variant);
        if (question === undefined) continue;
        items.push({ id: a.id, prompt: question.prompt, criteria: question.rubric.criteria, answer: a.answer.text });
      }
      courseIds.add(a.item.courseId);
    }
    if (items.length === 0) return;

    const courseLessons: Lesson[] = [];
    for (const courseId of courseIds) {
      const course = await vault.readCourse(courseId);
      if (course.ok) courseLessons.push(...(await readOutlineLessons(vault, course.value)).values());
    }
    const graded = await grader.grade({ items, knownMistakes: declaredMistakes(courseLessons) });
    if (!graded.ok) {
      if (graded.error.kind === "invalid") items.forEach(countInvalid);
      return;
    }
    graded.value.results.filter((r) => r.status === "invalid").forEach(countInvalid);
    const { model, runId } = graded.value;
    const results = graded.value.results.flatMap((r) => (r.status === "graded" ? [r] : []));

    await serialize(async () => {
      const current = new Map((await vault.listAssessments()).map((a) => [a.id, a]));
      let state = await vault.readReviewState();
      let changed = false;
      for (const result of results) {
        const a = current.get(result.id);
        const lesson = a === undefined ? undefined : lessons.get(lessonRefKey({ courseId: a.item.courseId, lessonId: a.item.lessonId }));
        if (a === undefined || a.status !== "pendente" || lesson == null) continue;
        const at = now();
        const score = combineScore(a.option?.correct ?? null, scoreFromCriteria(result.criteria));
        const { item } = a;
        const card = item.target === "card" ? lessonCards(lesson).find((c) => c.id === item.cardId) : undefined;
        const question = item.target === "exercise" ? lesson.exercise : card && cardQuestion(card, a.variant);
        const corrected: Assessment = {
          ...a,
          status: "corrigida",
          score,
          mistake: assessmentMistake({ misconceptions: question?.rubric.misconceptions, chosen: a.answer.option, graded: result.mistake, score }),
          criteria: result.criteria,
          gradedBy: { by: "grader", model, runId },
          gradedAt: at.toISOString(),
          ...(result.reasoning === null ? {} : { followUp: result.reasoning }),
        };
        await vault.saveAssessment(corrected);

        if (a.item.target === "exercise") {
          state = seedCards(state, lesson, a.item.courseId, score, new Date(a.answeredAt), a.answer.confidence);
        } else {
          const key = reviewCardKey(a.item, a.item.cardId);
          const card = state.cards[key];
          if (card !== undefined) state = { ...state, cards: { ...state.cards, [key]: applyAssessment(card, corrected) } };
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
