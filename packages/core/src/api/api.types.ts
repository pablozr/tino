import type { z } from "zod";
import type { Board } from "../board/board.types.ts";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import type { IndexStatus } from "../index/index.types.ts";
import type { PublicLesson, Rubric } from "../lesson/lesson.types.ts";
import type { VaultIssue, VaultTopic } from "../ports/vault.port.ts";
import type { TodaySession } from "../session/session.types.ts";
import type { ModelConfig } from "../tutor/models.types.ts";
import type { TutorEvent, TutorStatus } from "../tutor/tutor.types.ts";
import type { chatRequestSchema, completeLessonRequestSchema, itemStatusRequestSchema, revealRequestSchema } from "./api.schema.ts";

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type RevealRequest = z.infer<typeof revealRequestSchema>;
export type ItemStatusRequest = z.infer<typeof itemStatusRequestSchema>;
export type CompleteLessonRequest = z.infer<typeof completeLessonRequestSchema>;

/** GET /health: só booleanos e o rótulo da origem, nunca valores do ambiente. */
export type HealthResponse = {
  app: "tino";
  ok: boolean;
  pid: number;
  startedAt: string;
  env: { apiKeyWasSet: boolean; authTokenWasSet: boolean };
  tutor: { lastApiKeySource: string | null };
  index: IndexStatus;
  models: ModelConfig;
};

/** Corpo de toda resposta de erro da API. */
export type ApiErrorBody = {
  error: {
    code: "invalid_input" | "not_found" | "conflict" | "forbidden" | "unsupported_media_type" | "payload_too_large" | "internal";
    message: string;
    issues?: { path: string; message: string }[];
  };
};

/** GET /api/overview */
export type OverviewResponse = {
  profileExists: boolean;
  courses: CourseSummary[];
  todayRemaining: number;
  boardPending: number;
  issues: VaultIssue[];
  tutor: TutorStatus;
};

export type TodayAndamento = {
  plan: { week: number; total: number } | null;
  course: { id: string; title: string; done: number; total: number } | null;
  last14: boolean[];
  sessions14: number;
  streakNote: string | null;
};

/** GET /api/today */
export type TodayResponse = {
  session: TodaySession | null;
  needsInterview: boolean;
  andamento: TodayAndamento;
};

/** GET /api/courses/:c/lessons/:l (sem a régua) */
export type LessonResponse = {
  courseId: string;
  courseTitle: string;
  lesson: PublicLesson;
  fileName: string;
  filePath: string;
  completedAt: string | null;
};

/** POST /api/courses/:c/lessons/:l/reveal */
export type RevealResponse = { rubric: Rubric };

/** GET /api/board */
export type BoardResponse = Board;

/** GET /api/conversation */
export type ConversationResponse = { entries: ConversationEntry[] };

/** Linhas NDJSON de POST /api/chat; o `done` só sai depois de gravar no disco. */
export type ChatStreamEvent = TutorEvent | { type: "done"; entry: ConversationEntry };

/** Eventos de GET /api/events (SSE). */
export type ServerEvent = { type: "hello"; serverStartedAt: string } | { type: "change"; topics: VaultTopic[] };
