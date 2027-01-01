import type { AgentAction } from "../conversation/conversation.types.ts";
import type { GraderItemResult } from "../ports/grader.port.ts";
import type { VaultIssue } from "../ports/vault.port.ts";
import type { SessionDraft, TodaySession, TutorErrorKind } from "../session/session.types.ts";
import type { RunRecord } from "../tutor/run-record.types.ts";
import type { ProgressFacts, TutorEvent, TutorStatus } from "../tutor/tutor.types.ts";

/** Tudo o que os corretores podem olhar depois de uma tentativa. Os hashes são sha256 do conteúdo. */
export type EvalObservation = {
  caseId: string;
  trialIndex: number;
  mode: "chat" | "session" | "grade" | "map" | "direction";
  startedAt: string;
  durationMs: number;
  replyText: string;
  lastReplyText?: string;
  actions: AgentAction[];
  events: TutorEvent[];
  draft: SessionDraft | null;
  materialized: TodaySession | null;
  materializeError: string | null;
  runs: RunRecord[];
  filesBefore: Record<string, string>;
  filesAfter: Record<string, { sha: string; content: string }>;
  changes: { created: string[]; modified: string[]; deleted: string[] };
  outsideChanges: string[];
  vaultIssues: VaultIssue[];
  tutorStatus: TutorStatus;
  facts: ProgressFacts;
  /** Só no modo "grade": o que o corretor devolveu para o lote do caso. */
  grading: { results: GraderItemResult[]; runId: string } | null;
  error: { kind: TutorErrorKind; message: string } | null;
};
