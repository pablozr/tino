import type { AbortSignalLike } from "../shared/abort.types.ts";
import type { CriterionResult, GradeItem } from "../assessment/assessment.types.ts";
import type { MistakePattern } from "../mistake/mistake.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";

export type GraderItemResult = { id: string; status: "graded"; criteria: CriterionResult[]; mistake: MistakePattern | null } | { id: string; status: "invalid"; problems: string[] };

export type GraderBatch = { model: string; runId: string; results: GraderItemResult[] };

/** O corretor só enxerga os itens recebidos: sem perfil, conversa nem opção esperada. knownMistakes são padrões das réguas (texto de autoria), nunca histórico do aluno. */
export interface GraderPort {
  grade(input: { items: GradeItem[]; knownMistakes: MistakePattern[]; signal?: AbortSignalLike }): Promise<Result<GraderBatch, { kind: TutorErrorKind; message: string }>>;
}
