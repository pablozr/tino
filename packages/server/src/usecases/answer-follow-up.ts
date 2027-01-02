import type { LanguagePreference } from "@tino/core";
import { exerciseAssessment, exerciseGradeItem, revealRubric, toLocalDate } from "@tino/core";
import type { Assessment, FollowUpItem, FollowUpRequest, FollowUpResponse, GraderPort, LessonRef, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";

/**
 * Grava a segunda resposta (ou o pulo) da pergunta sobre o raciocínio e devolve a avaliação com a régua. Idempotente: sem pergunta em aberto
 * devolve a avaliação como está; repetir depois de um veredito nulo tenta de novo com a resposta guardada (card 395).
 * Três fases como o envio do exercício: grava na fila, pede o veredito fora dela e aplica relendo a avaliação.
 * O motivo do veredito volta só nesta resposta (`followUpReason`): não é gravado (ADR 0022).
 * Sem veredito (corretor fora do ar) a resposta fica com `verdict: null` e `gradingError` diz o motivo. Nunca muda nota, cartões nem calibração. Não chamar de dentro da fila: trava.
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
    if (existing.status !== "corrigida" || followUp === undefined || followUp.question === null) return { assessment: existing };

    if ("skip" in body) {
      if (followUp.reply !== undefined || followUp.skipped === true) return { assessment: existing };
      const skipped: Assessment = { ...existing, followUp: { ...followUp, skipped: true } };
      await vault.saveAssessment(skipped);
      return { assessment: skipped };
    }
    const item = { exercise: exerciseGradeItem(lesson, existing), steps: followUp.steps, question: followUp.question };
    if (followUp.skipped === true) return { assessment: existing };
    if (followUp.reply === undefined) {
      const reply = { text: body.text, answeredAt: now().toISOString(), verdict: null };
      const answered: Assessment = { ...existing, followUp: { ...followUp, reply } };
      await vault.saveAssessment(answered);
      return { assessment: answered, answeredAt: reply.answeredAt, item: { ...item, reply: body.text } };
    }
    if (followUp.reply.verdict === null) {
      return { assessment: existing, answeredAt: followUp.reply.answeredAt, item: { ...item, reply: followUp.reply.text } };
    }
    return { assessment: existing };
  });
  if (first.item === undefined) return { assessment: first.assessment, rubric };

  const checked = await grader.checkFollowUp({ item: first.item });
  const { assessment: answered, answeredAt } = first;

  const { assessment, followUpReason } = await serialize(async (): Promise<{ assessment: Assessment; followUpReason?: string }> => {
    const day = toLocalDate(new Date(answered.answeredAt));
    const current = (await vault.listAssessments({ from: day, to: day })).find((a) => a.id === answered.id) ?? answered;
    const { followUp } = current;
    if (!checked.ok || followUp?.reply === undefined || followUp.reply.answeredAt !== answeredAt || followUp.reply.verdict !== null) return { assessment: current };

    const judged: Assessment = { ...current, followUp: { ...followUp, reply: { ...followUp.reply, verdict: checked.value.verdict } } };
    await vault.saveAssessment(judged);
    return { assessment: judged, followUpReason: checked.value.justification };
  });
  const pendingVerdict = assessment.followUp?.reply?.verdict === null;
  return {
    assessment,
    rubric,
    ...(followUpReason !== undefined ? { followUpReason } : {}),
    ...(pendingVerdict && !checked.ok ? { gradingError: checked.error.kind } : {}),
  };
}
