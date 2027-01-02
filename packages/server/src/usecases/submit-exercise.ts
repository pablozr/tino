import type { LanguagePreference } from "@tino/core";
import { assessmentId, assessmentMistake, checkOption, combineScore, declaredMistakes, exerciseAssessment, exerciseGradeItem, isBlankAnswer, revealRubric, scoreFromCriteria, seedCards, toLocalDate } from "@tino/core";
import type { Assessment, GraderPort, LessonRef, SubmitExerciseRequest, SubmitExerciseResponse, TutorErrorKind, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";
import { readOutlineLessons } from "./read-outline-lessons.ts";

/**
 * Grava a avaliação do exercício e devolve a régua. Idempotente: reenviar devolve a avaliação já gravada;
 * se ela ainda estiver pendente, tenta corrigi-la de novo com a resposta guardada (card 395: recupera depois do login).
 * A opção é conferida pelo core; só o texto vai ao corretor. Três fases: grava na fila, corrige fora dela e aplica o resultado na fila
 * relendo a avaliação (só se ainda estiver pendente). Sem correção a avaliação fica pendente e `gradingError` diz o motivo.
 * Não chamar de dentro da fila: trava.
 */
export async function submitExercise(
  deps: { vault: VaultPort; grader: GraderPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  ref: LessonRef,
  body: SubmitExerciseRequest,
): Promise<SubmitExerciseResponse> {
  const { vault, grader, now, serialize } = deps;
  const language = await currentLanguage(deps.language);
  const t = serverMessages[language];
  const found = await vault.readLesson(ref);
  if (!found.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
  const lesson = found.value;
  const rubric = revealRubric(lesson);

  const first = await serialize(async (): Promise<{ assessment: Assessment; needsGrade: boolean }> => {
    const item = { target: "exercise" as const, ...ref };
    const existing = exerciseAssessment(await vault.listAssessments(), ref);
    if (existing) return { assessment: existing, needsGrade: existing.status === "pendente" };

    const options = lesson.exercise.options;
    if (body.option !== undefined && (options === undefined || body.option > options.length)) {
      throw new HttpError(400, "invalid_input", t.exerciseOptionOutOfRange);
    }
    if (body.option === undefined && options !== undefined) throw new HttpError(400, "invalid_input", t.exerciseOptionMissing);

    const answer = { ...(body.option === undefined ? {} : { option: body.option }), text: body.text.trim(), confidence: body.confidence };
    const answeredAt = now().toISOString();
    const optionCheck = body.option !== undefined && rubric.expectedOption !== undefined ? checkOption(body.option, rubric.expectedOption) : null;
    const base: Assessment = {
      id: assessmentId(item, answeredAt),
      item,
      answer,
      answeredAt,
      elapsedMs: body.elapsedMs,
      status: "pendente",
      score: null,
      option: optionCheck,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    };

    if (answer.text !== "") {
      await vault.saveAssessment(base);
      return { assessment: base, needsGrade: true };
    }
    // Sem texto não há o que o corretor avaliar: a parte de texto vale 0 quando o exercício a pede.
    const wantsText = lesson.exercise.answerLabel !== undefined || options === undefined;
    const score = isBlankAnswer(answer) ? 0 : combineScore(optionCheck?.correct ?? null, wantsText ? 0 : null);
    const mistake = assessmentMistake({ misconceptions: lesson.exercise.rubric.misconceptions, chosen: body.option, graded: null, score });
    const corrected: Assessment = { ...base, status: "corrigida", score, mistake, gradedBy: { by: "core" }, gradedAt: answeredAt };
    await vault.saveAssessment(corrected);
    const state = await vault.readReviewState();
    const seeded = seedCards(state, lesson, ref.courseId, score, now(), body.confidence);
    if (Object.keys(seeded.cards).length !== Object.keys(state.cards).length) await vault.writeReviewState(seeded);
    await refreshProfileAssessments(vault, now());
    return { assessment: corrected, needsGrade: false };
  });
  if (!first.needsGrade || first.assessment.status !== "pendente") return { assessment: first.assessment, rubric };

  const pending = first.assessment;
  const course = await vault.readCourse(ref.courseId);
  const knownMistakes = declaredMistakes(course.ok ? [...(await readOutlineLessons(vault, course.value)).values()] : [lesson]);
  const graded = await grader.grade({ items: [exerciseGradeItem(lesson, pending)], knownMistakes });
  const match = graded.ok ? graded.value.results.find((r) => r.id === pending.id) : undefined;
  const result = match?.status === "graded" ? match : undefined;
  const gradingError: TutorErrorKind | undefined = !graded.ok ? graded.error.kind : result === undefined ? "invalid" : undefined;

  const assessment = await serialize(async (): Promise<Assessment> => {
    const day = toLocalDate(new Date(pending.answeredAt));
    const current = (await vault.listAssessments({ from: day, to: day })).find((a) => a.id === pending.id) ?? pending;
    if (!graded.ok || result === undefined || current.status !== "pendente") return current;

    const at = now();
    const score = combineScore(current.option?.correct ?? null, scoreFromCriteria(result.criteria));
    const corrected: Assessment = {
      ...current,
      status: "corrigida",
      score,
      mistake: assessmentMistake({ misconceptions: lesson.exercise.rubric.misconceptions, chosen: current.answer.option, graded: result.mistake, score }),
      criteria: result.criteria,
      gradedBy: { by: "grader", model: graded.value.model, runId: graded.value.runId },
      gradedAt: at.toISOString(),
      ...(result.reasoning === null ? {} : { followUp: result.reasoning }),
    };
    await vault.saveAssessment(corrected);
    const state = await vault.readReviewState();
    const seeded = seedCards(state, lesson, ref.courseId, score, new Date(current.answeredAt), current.answer.confidence);
    if (Object.keys(seeded.cards).length !== Object.keys(state.cards).length) await vault.writeReviewState(seeded);
    await refreshProfileAssessments(vault, at);
    return corrected;
  });
  return { assessment, rubric, ...(assessment.status === "pendente" && gradingError ? { gradingError } : {}) };
}
