import { followUpOutputSchema } from "@tino/core";
import type { AbortSignalLike, FollowUpItem, FollowUpOutput, Result, TutorErrorKind } from "@tino/core";
import { loadPrompt, localizedPrompt, renderTemplate } from "../prompt-files.ts";
import { runStructuredQuery } from "../../structured/structured-query.ts";
import { answerMark, type runGrading } from "./run-grading.ts";

/** Julga a segunda resposta num query só, sem ferramentas: devolve `fechou` ou `ainda_nao` e uma linha de justificativa. Não toca em nota nem em critérios. */
export async function runFollowUp(deps: Parameters<typeof runGrading>[0], input: { item: FollowUpItem; signal?: AbortSignalLike }): Promise<Result<FollowUpOutput, { kind: TutorErrorKind; message: string }>> {
  const language = deps.language ? await deps.language() : "pt";
  const system = localizedPrompt("follow-up.system", language);
  const user = loadPrompt("follow-up.user");
  const { item } = input;
  const answerTagMark = answerMark(item.exercise.answer);
  const replyTagMark = answerMark(item.reply);
  const rendered = [
    `<item id="${item.exercise.id}">`,
    `Enunciado: ${item.exercise.prompt}`,
    ...(item.exercise.context !== undefined ? [`Contexto: ${item.exercise.context}`] : []),
    "Critérios:",
    ...item.exercise.criteria.map((criterion, i) => `${i + 1}. ${criterion}`),
    `<resposta id="${item.exercise.id}" marca="${answerTagMark}">`,
    item.exercise.answer,
    `</resposta marca="${answerTagMark}">`,
    "Passos do raciocínio:",
    ...item.steps.map((step, i) => `${i + 1}. "${step.quote}"${step.gap !== undefined ? ` (não se sustenta: ${step.gap})` : ""}`),
    `Pergunta feita ao aluno: ${item.question}`,
    `<segunda-resposta id="${item.exercise.id}" marca="${replyTagMark}">`,
    item.reply,
    `</segunda-resposta marca="${replyTagMark}">`,
    "</item>",
  ].join("\n");

  return runStructuredQuery({
    runtime: deps.runtime,
    schema: followUpOutputSchema,
    model: deps.models.grader,
    env: deps.env,
    cwd: deps.cwd,
    system: { ...system, version: `${system.version}+${user.version}` },
    prompt: renderTemplate(user.text, { item: rendered }),
    limits: deps.limits,
    web: false,
    validate: (value) => ({ ok: true, value }),
    kind: "grader",
    signal: input.signal ?? new AbortController().signal,
    now: deps.now,
    parentRunId: null,
    onRun: deps.onRun,
  });
}
