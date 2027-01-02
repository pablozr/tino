import type { z } from "zod";
import type { languageSchema } from "./language.schema.ts";
import type {
  answerCardResponseSchema,
  apiErrorBodySchema,
  boardResponseSchema,
  chatStreamEventSchema,
  conversationResponseSchema,
  preparationResponseSchema,
  runningTurnSchema,
  directionViewSchema,
  directionsResponseSchema,
  enginePreferenceResponseSchema,
  engineUpdatesResponseSchema,
  selectorEngineIdSchema,
  enginesResponseSchema,
  followUpResponseSchema,
  healthResponseSchema,
  lessonResponseSchema,
  overviewCourseSchema,
  overviewResponseSchema,
  reviewAssessmentsResponseSchema,
  routineResponseSchema,
  savedResponseSchema,
  serverEventSchema,
  submitExerciseResponseSchema,
  todayAndamentoSchema,
  todayResponseSchema,
  mistakesResponseSchema,
  calibrationResponseSchema,
  evidenceResponseSchema,
  trailResponseSchema,
} from "./response.schema.ts";
import type { serverConfigSchema } from "./server-config.schema.ts";
import type { answerCardRequestSchema, answerStepRequestSchema, archiveCourseRequestSchema, chatRequestSchema, chooseDirectionRequestSchema, closeWeekRequestSchema, focusCourseRequestSchema, followUpRequestSchema, itemStatusRequestSchema, researchDirectionRequestSchema, routineRequestSchema, saveRequestSchema, submitExerciseRequestSchema } from "./api.schema.ts";

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type SubmitExerciseRequest = z.infer<typeof submitExerciseRequestSchema>;
export type AnswerStepRequest = z.infer<typeof answerStepRequestSchema>;
export type FollowUpRequest = z.infer<typeof followUpRequestSchema>;
export type AnswerCardRequest = z.infer<typeof answerCardRequestSchema>;
export type ItemStatusRequest = z.infer<typeof itemStatusRequestSchema>;
export type SaveRequest = z.infer<typeof saveRequestSchema>;
export type ArchiveCourseRequest = z.infer<typeof archiveCourseRequestSchema>;
export type FocusCourseRequest = z.infer<typeof focusCourseRequestSchema>;
export type ResearchDirectionRequest = z.infer<typeof researchDirectionRequestSchema>;
export type ChooseDirectionRequest = z.infer<typeof chooseDirectionRequestSchema>;
export type RoutineRequest = z.infer<typeof routineRequestSchema>;
export type CloseWeekRequest = z.infer<typeof closeWeekRequestSchema>;

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type SelectorEngineId = z.infer<typeof selectorEngineIdSchema>;
export type EnginePreferenceResponse = z.infer<typeof enginePreferenceResponseSchema>;
export type EngineUpdatesResponse = z.infer<typeof engineUpdatesResponseSchema>;
export type Language = z.infer<typeof languageSchema>;
export type EnginesResponse = z.infer<typeof enginesResponseSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type OverviewCourse = z.infer<typeof overviewCourseSchema>;
export type TrailResponse = z.infer<typeof trailResponseSchema>;
export type MistakesResponse = z.infer<typeof mistakesResponseSchema>;
export type CalibrationResponse = z.infer<typeof calibrationResponseSchema>;
export type EvidenceResponse = z.infer<typeof evidenceResponseSchema>;
export type OverviewResponse = z.infer<typeof overviewResponseSchema>;
export type TodayAndamento = z.infer<typeof todayAndamentoSchema>;
export type TodayResponse = z.infer<typeof todayResponseSchema>;
export type LessonResponse = z.infer<typeof lessonResponseSchema>;
export type SubmitExerciseResponse = z.infer<typeof submitExerciseResponseSchema>;
export type FollowUpResponse = z.infer<typeof followUpResponseSchema>;
export type AnswerCardResponse = z.infer<typeof answerCardResponseSchema>;
export type ReviewAssessmentsResponse = z.infer<typeof reviewAssessmentsResponseSchema>;
export type DirectionView = z.infer<typeof directionViewSchema>;
export type DirectionRun = NonNullable<DirectionsResponse["run"]>;
export type DirectionsResponse = z.infer<typeof directionsResponseSchema>;
export type RoutineResponse = z.infer<typeof routineResponseSchema>;
export type SavedResponse = z.infer<typeof savedResponseSchema>;
export type BoardResponse = z.infer<typeof boardResponseSchema>;
export type RunningTurn = z.infer<typeof runningTurnSchema>;
/** O que o Rumo está fazendo no servidor, do jeito que foi pedido. */
export type DirectionTask = ({ kind: "research" } & ResearchDirectionRequest) | { kind: "choose"; name: string; directionId: string };
export type PreparationResponse = z.infer<typeof preparationResponseSchema>;
export type ConversationResponse = z.infer<typeof conversationResponseSchema>;
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
export type ServerEvent = z.infer<typeof serverEventSchema>;

export type ServerConfig = z.infer<typeof serverConfigSchema>;
