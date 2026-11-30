import type { z } from "zod";
import type {
  cardSchema,
  checkSchema,
  exerciseKindSchema,
  lessonMetaSchema,
  lessonRefSchema,
  lessonSchema,
  publicLessonSchema,
  rubricSchema,
} from "./lesson.schema.ts";

export type Lesson = z.infer<typeof lessonSchema>;
export type PublicLesson = z.infer<typeof publicLessonSchema>;
export type LessonRef = z.infer<typeof lessonRefSchema>;
export type ExerciseKind = z.infer<typeof exerciseKindSchema>;
export type Rubric = z.infer<typeof rubricSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Check = z.infer<typeof checkSchema>;
export type LessonMeta = z.infer<typeof lessonMetaSchema>;
