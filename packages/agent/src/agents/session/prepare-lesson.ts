import type { AbortSignalLike, Result, TutorErrorKind, TutorPort } from "@tino/core";
import { tutorErrorMessage } from "../../errors/classify-error.ts";
import { agentMessages, researchingLessonStatus } from "../../messages.ts";
import type { AgentDeps, ToolContext } from "../../tools/tool-context.ts";
import type { ToolOutcome } from "../../tools/tool-result.ts";
import { authorCourse, authorLesson } from "../author/run-authoring.ts";

/** Chama o autor sem abrir o chat. Ele grava tudo de uma vez ou nada; o que já existe também serve a quem pediu. */
async function askAuthor(deps: AgentDeps, signal: AbortSignalLike, write: (ctx: ToolContext) => Promise<ToolOutcome>, onStatus?: (text: string) => void): Promise<Result<null, { kind: TutorErrorKind; message: string }>> {
  let kind = "unknown" as TutorErrorKind;
  const outcome = await write({
    ...deps,
    counters: new Map(),
    emit: (event) => {
      if (event.type !== "status") return;
      // O autor avisa antes de cada escrita. O que estourou antes dela (o sinal de fontes, a versão com fontes) não explica a falha dela.
      kind = "unknown";
      onStatus?.(event.text);
    },
    onCall: () => {},
    // O resultado do autor é um texto para o modelo; o tipo da falha só sai no registro da execução.
    onRun: (record) => {
      // Depois de um estouro ainda há a correção por campo; se ela também falhar, o que o aluno precisa saber é do tempo.
      // As rodadas do autor sem web só acabam por saída recusada: não é limite de uso nem cobrança.
      if (kind !== "timeout") kind = record.resultSubtype === "error_max_turns" ? "invalid" : (record.errorKind ?? "unknown");
      deps.onRun(record);
    },
    signal,
    parentRunId: null,
    proposed: { draft: null },
  });
  if (outcome.ok || outcome.code === "conflict") return { ok: true, value: null };
  return { ok: false, error: { kind, message: kind === "timeout" ? agentMessages.pt.authorTimeout : tutorErrorMessage(kind) } };
}

export function prepareLesson(deps: AgentDeps, { signal, onResearch, ...lesson }: Parameters<TutorPort["prepareLesson"]>[0]) {
  return askAuthor(deps, signal, (ctx) => authorLesson(ctx, lesson), (text) => onResearch?.(text === researchingLessonStatus(lesson.lessonId)));
}

export function createCourse(deps: AgentDeps, { signal, ...course }: { courseId: string; brief: string; signal: AbortSignalLike }) {
  return askAuthor(deps, signal, (ctx) => authorCourse(ctx, course));
}
