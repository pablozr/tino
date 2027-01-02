import type { z } from "zod";
import type {
  cardSchema,
  cardVariantSchema,
  checkSchema,
  exerciseKindSchema,
  lessonMetaSchema,
  lessonRefSchema,
  lessonSchema,
  lessonStepSchema,
  publicLessonSchema,
  rubricSchema,
  stepCheckSchema,
} from "./lesson.schema.ts";

export type Lesson = z.infer<typeof lessonSchema>;
/** Passo da aula. Nada nele vale nota, por isso a tela recebe as respostas junto. */
export type LessonStep = z.infer<typeof lessonStepSchema>;
/** Checagem do passo e também o segundo caso. */
export type StepCheck = z.infer<typeof stepCheckSchema>;
export type PublicLesson = z.infer<typeof publicLessonSchema>;
export type LessonRef = z.infer<typeof lessonRefSchema>;
export type ExerciseKind = z.infer<typeof exerciseKindSchema>;
export type Rubric = z.infer<typeof rubricSchema>;
export type Card = z.infer<typeof cardSchema>;
/** Pergunta com a própria régua: a original do cartão ou a do caso novo (`variant`). */
export type CardQuestion = z.infer<typeof cardVariantSchema>;
export type Check = z.infer<typeof checkSchema>;
export type LessonMeta = z.infer<typeof lessonMetaSchema>;
