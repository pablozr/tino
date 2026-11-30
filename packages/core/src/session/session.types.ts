import type { z } from "zod";
import type { LessonMeta, LessonRef } from "../lesson/lesson.types.ts";
import type {
  generationStateSchema,
  itemStatusSchema,
  sessionDraftSchema,
  sessionItemSchema,
  todaySessionSchema,
  tutorErrorKindSchema,
} from "./session.schema.ts";

export type TodaySession = z.infer<typeof todaySessionSchema>;
export type SessionItem = z.infer<typeof sessionItemSchema>;
export type ItemStatus = z.infer<typeof itemStatusSchema>;
export type GenerationState = z.infer<typeof generationStateSchema>;
export type TutorErrorKind = z.infer<typeof tutorErrorKindSchema>;
export type SessionDraft = z.infer<typeof sessionDraftSchema>;

export type NextLesson = { ref: LessonRef; meta: LessonMeta; courseTitle: string };
