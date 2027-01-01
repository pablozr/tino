import type { AbortSignalLike, Result, TutorErrorKind } from "@tino/core";
import { tutorErrorMessage } from "../../errors/classify-error.ts";
import type { AgentDeps } from "../../tools/tool-context.ts";
import { authorLesson } from "../author/run-authoring.ts";

/** Pede a aula ao autor sem abrir o chat. O autor grava tudo de uma vez ou nada; a aula já existir também serve a quem pediu. */
export async function prepareLesson(
  deps: AgentDeps,
  input: { courseId: string; lessonId: string; brief: string; signal: AbortSignalLike },
): Promise<Result<null, { kind: TutorErrorKind; message: string }>> {
  const { signal, ...lesson } = input;
  let kind: TutorErrorKind = "unknown";
  const outcome = await authorLesson(
    {
      ...deps,
      counters: new Map(),
      emit: () => {},
      onCall: () => {},
      // O resultado do autor é um texto para o modelo; o tipo da falha só sai no registro da execução.
      onRun: (record) => {
        kind = record.errorKind ?? "unknown";
        deps.onRun(record);
      },
      signal,
      parentRunId: null,
      proposed: { draft: null },
    },
    lesson,
  );
  if (outcome.ok || outcome.code === "conflict") return { ok: true, value: null };
  return { ok: false, error: { kind, message: tutorErrorMessage(kind) } };
}
