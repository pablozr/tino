import type { z } from "zod";
import type {
  apiErrorBodySchema,
  boardResponseSchema,
  chatStreamEventSchema,
  conversationResponseSchema,
  healthResponseSchema,
  lessonResponseSchema,
  overviewCourseSchema,
  overviewResponseSchema,
  revealResponseSchema,
  serverEventSchema,
  submitExerciseResponseSchema,
  todayAndamentoSchema,
  todayResponseSchema,
} from "./response.schema.ts";
import type { serverConfigSchema } from "./server-config.schema.ts";
import type { chatRequestSchema, itemStatusRequestSchema, revealRequestSchema, submitExerciseRequestSchema } from "./api.schema.ts";

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type RevealRequest = z.infer<typeof revealRequestSchema>;
export type SubmitExerciseRequest = z.infer<typeof submitExerciseRequestSchema>;
export type ItemStatusRequest = z.infer<typeof itemStatusRequestSchema>;

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type OverviewCourse = z.infer<typeof overviewCourseSchema>;
export type OverviewResponse = z.infer<typeof overviewResponseSchema>;
export type TodayAndamento = z.infer<typeof todayAndamentoSchema>;
export type TodayResponse = z.infer<typeof todayResponseSchema>;
export type LessonResponse = z.infer<typeof lessonResponseSchema>;
export type RevealResponse = z.infer<typeof revealResponseSchema>;
export type SubmitExerciseResponse = z.infer<typeof submitExerciseResponseSchema>;
export type BoardResponse = z.infer<typeof boardResponseSchema>;
export type ConversationResponse = z.infer<typeof conversationResponseSchema>;
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
export type ServerEvent = z.infer<typeof serverEventSchema>;

export type ServerConfig = z.infer<typeof serverConfigSchema>;
