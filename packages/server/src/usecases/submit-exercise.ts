import { assessmentId, checkOption, combineScore, isBlankAnswer, revealRubric, scoreFromCriteria, seedCards } from "@tino/core";
import type { Assessment, GraderPort, LessonRef, SubmitExerciseRequest, SubmitExerciseResponse, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";

/**
 * Grava a avaliação do exercício e devolve a régua. Idempotente: reenviar devolve a avaliação já gravada.
 * A opção é conferida pelo core; só o texto vai ao corretor, e sem correção a avaliação fica pendente.
 */
export async function submitExercise(
  deps: { vault: VaultPort; grader: GraderPort; now: () => Date },
  ref: LessonRef,
  body: SubmitExerciseRequest,
): Promise<SubmitExerciseResponse> {
  const { vault, grader, now } = deps;
  const found = await vault.readLesson(ref);
  if (!found.ok) throw new HttpError(404, "not_found", found.error.message);
  const lesson = found.value;
  const rubric = revealRubric(lesson);

  const item = { target: "exercise" as const, ...ref };
  const existing = (await vault.listAssessments()).find((a) => a.item.target === "exercise" && a.item.courseId === ref.courseId && a.item.lessonId === ref.lessonId);
  if (existing) return { assessment: existing, rubric };

  const options = lesson.exercise.options;
  if (body.option !== undefined && (options === undefined || body.option > options.length)) {
    throw new HttpError(400, "invalid_input", "Opção fora do intervalo do exercício.");
  }

  const answer = { ...(body.option === undefined ? {} : { option: body.option }), text: body.text.trim() };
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

  let assessment: Assessment;
  if (answer.text === "") {
    // Sem texto não há o que o corretor avaliar: a parte de texto vale 0 quando o exercício a pede.
    const wantsText = lesson.exercise.answerLabel !== undefined || options === undefined;
    const score = isBlankAnswer(answer) ? 0 : combineScore(optionCheck?.correct ?? null, wantsText ? 0 : null);
    assessment = { ...base, status: "corrigida", score, gradedBy: { by: "core" }, gradedAt: answeredAt };
    await vault.saveAssessment(assessment);
  } else {
    await vault.saveAssessment(base);
    assessment = base;
    const context = [lesson.exercise.context, body.option === undefined || options === undefined ? undefined : `Opção escolhida: ${options[body.option - 1]}`]
      .filter((part) => part !== undefined)
      .join("\n\n");
    const graded = await grader.grade({
      items: [{ id: base.id, prompt: lesson.exercise.prompt, ...(context === "" ? {} : { context }), criteria: rubric.criteria, answer: answer.text }],
    });
    const result = graded.ok ? graded.value.results.find((r) => r.id === base.id) : undefined;
    if (graded.ok && result?.status === "graded") {
      assessment = {
        ...base,
        status: "corrigida",
        score: combineScore(optionCheck?.correct ?? null, scoreFromCriteria(result.criteria)),
        criteria: result.criteria,
        gradedBy: { by: "grader", model: graded.value.model, runId: graded.value.runId },
        gradedAt: now().toISOString(),
      };
      await vault.saveAssessment(assessment);
    }
  }

  if (assessment.score !== null) {
    const state = await vault.readReviewState();
    const seeded = seedCards(state, lesson, ref.courseId, assessment.score, now());
    if (Object.keys(seeded.cards).length !== Object.keys(state.cards).length) await vault.writeReviewState(seeded);
    await refreshProfileAssessments(vault);
  }
  return { assessment, rubric };
}
