import type { AbortSignalLike, IndexPort, ModelConfig, RunRecord, SessionDraft, TutorEvent, VaultPort } from "@tino/core";
import type { Limits } from "../config/limits.ts";
import type { QueryFn } from "../run/query-fn.ts";

export type ToolContext = {
  vault: VaultPort;
  index: IndexPort;
  limits: Limits;
  models: ModelConfig;
  env: Record<string, string>;
  cwd: string;
  now: () => Date;
  queryFn: QueryFn;
  /** Chamadas por ferramenta no turno atual, para `limits.chat.perMessage`. */
  counters: Map<string, number>;
  /** Trocados a cada turno pelo chat. */
  emit: (event: TutorEvent) => void;
  onCall: (call: { name: string; ok: boolean; errorCode: string | null; durationMs: number }) => void;
  onRun: (record: RunRecord) => void;
  signal: AbortSignalLike;
  parentRunId: string | null;
  /** Preenchido por `propose_session`. */
  proposed: { draft: SessionDraft | null };
};
