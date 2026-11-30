import type { AbortSignalLike } from "../shared/abort.types.ts";
import type { CriterionResult, GradeItem } from "../assessment/assessment.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";

export type GraderItemResult = { id: string; status: "graded"; criteria: CriterionResult[] } | { id: string; status: "invalid"; problems: string[] };

export type GraderBatch = { model: string; runId: string; results: GraderItemResult[] };

/** O corretor só enxerga os itens recebidos: sem perfil, conversa nem opção esperada. */
export interface GraderPort {
  grade(input: { items: GradeItem[]; signal?: AbortSignalLike }): Promise<Result<GraderBatch, { kind: TutorErrorKind; message: string }>>;
}
