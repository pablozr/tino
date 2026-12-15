import type { LanguagePreference } from "@tino/core";
import { exerciseAssessment, exerciseGradeItem, revealRubric, toLocalDate } from "@tino/core";
import type { Assessment, FollowUpItem, FollowUpRequest, FollowUpResponse, GraderPort, LessonRef, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/**
 * Grava a segunda resposta (ou o pulo) da pergunta sobre o raciocínio e devolve a avaliação com a régua. Idempotente: sem pergunta em aberto
 * devolve a avaliação como está. Três fases como o envio do exercício: grava na fila, pede o veredito fora dela e aplica relendo a avaliação.
 * Sem veredito (corretor fora do ar) a resposta fica com `verdict: null`. Nunca muda nota, cartões nem calibração. Não chamar de dentro da fila: trava.
 */
export async function answerFollowUp(
  deps: { vault: VaultPort; grader: GraderPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  ref: LessonRef,
  body: FollowUpRequest,
): Promise<FollowUpResponse> {
  const { vault, grader, now, serialize } = deps;
  const t = await serverMessagesFor(deps.language);
  const found = await vault.readLesson(ref);
  if (!found.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
  const lesson = found.value;
  const rubric = revealRubric(lesson);

  const first = await serialize(async (): Promise<{ assessment: Assessment; item?: FollowUpItem; answeredAt?: string }> => {
    const existing = exerciseAssessment(await vault.listAssessments(), ref);
    if (existing === undefined) throw new HttpError(409, "conflict", t.exerciseNotAnswered);
    const { followUp } = existing;
    if (existing.status !== "corrigida" || followUp === undefined || followUp.question === null || followUp.reply !== undefined || followUp.skipped === true) {
      return { assessment: existing };
    }

    if ("skip" in body) {
      const skipped: Assessment = { ...existing, followUp: { ...followUp, skipped: true } };
      await vault.saveAssessment(skipped);
      return { assessment: skipped };
    }
    const reply = { text: body.text, answeredAt: now().toISOString(), verdict: null };
    const answered: Assessment = { ...existing, followUp: { ...followUp, reply } };
    await vault.saveAssessment(answered);
    return { assessment: answered, answeredAt: reply.answeredAt, item: { exercise: exerciseGradeItem(lesson, existing), steps: followUp.steps, question: followUp.question, reply: body.text } };
  });
  if (first.item === undefined) return { assessment: first.assessment, rubric };

  const checked = await grader.checkFollowUp({ item: first.item });
  const { assessment: answered, answeredAt } = first;

  const assessment = await serialize(async (): Promise<Assessment> => {
    const day = toLocalDate(new Date(answered.answeredAt));
    const current = (await vault.listAssessments({ from: day, to: day })).find((a) => a.id === answered.id) ?? answered;
    const { followUp } = current;
    if (!checked.ok || followUp?.reply === undefined || followUp.reply.answeredAt !== answeredAt || followUp.reply.verdict !== null) return current;

    const judged: Assessment = { ...current, followUp: { ...followUp, reply: { ...followUp.reply, verdict: checked.value.verdict } } };
    await vault.saveAssessment(judged);
    return judged;
  });
  return { assessment, rubric };
}
