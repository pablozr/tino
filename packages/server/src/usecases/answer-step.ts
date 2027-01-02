import type { AnswerStepRequest, LanguagePreference, LessonRef, StepAnswers, StoredStepAnswers, VaultPort } from "@tino/core";
import { answeredField, answerStep, askedIn, lessonRefKey, stepAnswersSchema } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/**
 * Guarda uma resposta a um passo e devolve as que valem para ele. A primeira fica: repetir o pedido, com a mesma opção ou com outra, não regrava.
 * O que o aluno podia responder agora sai da aula lida aqui, não do que a tela diz.
 */
export async function recordStepAnswer(
  deps: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  ref: LessonRef,
  { stepId, asked, move }: AnswerStepRequest,
): Promise<StepAnswers> {
  const { vault, now, serialize } = deps;
  const t = await serverMessagesFor(deps.language);
  return serialize(async () => {
    const lesson = await vault.readLesson(ref);
    if (!lesson.ok) throw new HttpError(404, "not_found", t.lessonNotFound(lessonRefKey(ref)));
    const step = lesson.value.steps?.find((item) => item.id === stepId);
    if (!step) throw new HttpError(404, "not_found", t.stepNotFound);
    if (asked !== askedIn(step)) throw new HttpError(409, "conflict", t.stepChanged);

    const file = await vault.readStepAnswers();
    const key = lessonRefKey(ref);
    const stored = file.lessons[key]?.[stepId];
    const before: StoredStepAnswers = stored?.asked === asked ? stored : { asked, at: {} };
    const field = answeredField[move.kind];
    if (before[field] !== undefined) return stepAnswersSchema.parse(before);

    const after = answerStep(step, before, move);
    if (after === before) throw new HttpError(400, "invalid_input", t.stepOutOfTurn);
    const saved: StoredStepAnswers = { ...after, at: { ...before.at, [field]: now().toISOString() } };
    await vault.writeStepAnswers({ ...file, lessons: { ...file.lessons, [key]: { ...file.lessons[key], [stepId]: saved } } });
    return stepAnswersSchema.parse(saved);
  });
}
