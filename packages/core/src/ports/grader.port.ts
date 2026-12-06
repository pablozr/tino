import type { AbortSignalLike } from "../shared/abort.types.ts";
import type { CriterionResult, FollowUpItem, FollowUpOutput, GradeItem, Reasoning } from "../assessment/assessment.types.ts";
import type { MistakePattern } from "../mistake/mistake.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";

export type GraderItemResult = { id: string; status: "graded"; criteria: CriterionResult[]; mistake: MistakePattern | null; reasoning: Reasoning | null } | { id: string; status: "invalid"; problems: string[] };

export type GraderBatch = { model: string; runId: string; results: GraderItemResult[] };

/** O corretor só enxerga os itens recebidos: sem perfil, conversa nem opção esperada. knownMistakes são padrões das réguas (texto de autoria), nunca histórico do aluno. */
export interface GraderPort {
  grade(input: { items: GradeItem[]; knownMistakes: MistakePattern[]; signal?: AbortSignalLike }): Promise<Result<GraderBatch, { kind: TutorErrorKind; message: string }>>;
  /** Veredito curto da segunda resposta; não muda nota. */
  checkFollowUp(input: { item: FollowUpItem; signal?: AbortSignalLike }): Promise<Result<FollowUpOutput, { kind: TutorErrorKind; message: string }>>;
}
