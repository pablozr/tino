import { z } from "zod";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";

const count = z.number().int().min(0);

const reviewStep = {
  /** Aulas dos cartões, na ordem da revisão, com quantos faltam em cada uma. */
  lessons: z.array(z.object({ lessonRef: lessonRefSchema, cards: z.number().int().min(1) })).min(1),
  minutes: z.number().int().min(1),
};

const lessonStep = { lessonRef: lessonRefSchema, title: z.string(), courseTitle: z.string() };

/** `done` e `total` contam as aulas do curso em foco. */
const lessonCount = { done: count, total: count };

const continueLesson = z.object({ kind: z.literal("continue_lesson"), ...lessonStep, minutes: z.number().int().min(1), reason: z.object({ code: z.literal("lesson_started"), ...lessonCount }) });
const startLesson = z.object({ kind: z.literal("start_lesson"), ...lessonStep, minutes: z.number().int().min(1), reason: z.object({ code: z.literal("next_lesson"), ...lessonCount }) });
/** `minutes` é `null` quando o plano não estima a aula. */
const prepareLesson = z.object({ kind: z.literal("prepare_lesson"), ...lessonStep, minutes: z.number().int().min(1).nullable(), reason: z.object({ code: z.literal("lesson_not_written"), ...lessonCount }) });
const chooseDirection = z.object({
  kind: z.literal("choose_direction"),
  minutes: z.null(),
  reason: z.discriminatedUnion("code", [z.object({ code: z.literal("no_focus") }), z.object({ code: z.literal("course_finished"), ...lessonCount })]),
});

/** `reason` leva código e números; a frase é da interface. */
export const nextStepItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("continue_review"), ...reviewStep, reason: z.object({ code: z.literal("review_started"), answered: count, total: count }) }),
  continueLesson,
  z.object({
    kind: z.literal("review"),
    ...reviewStep,
    /** `due` venceram, `early` entraram antecipados e `requiredByNext`, entre os dois, são de aulas que a próxima exige. */
    reason: z.object({ code: z.literal("cards_due"), due: count, early: count, requiredByNext: count }),
  }),
  startLesson,
  prepareLesson,
  chooseDirection,
]);

export const nextStepSchema = z.object({ now: nextStepItemSchema, then: nextStepItemSchema.nullable() });

/** "Só tenho 10 minutos": a parte da revisão que cabe no tempo pedido ou, sem cartões, a própria aula. */
export const shortStepSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("review"),
    minutes: z.number().int().min(1),
    /** Na ordem da revisão. */
    cards: z.array(z.object({ lessonRef: lessonRefSchema, cardId: z.string() })).min(1),
    /** Cartões de hoje que ficam para depois. */
    remaining: count,
  }),
  continueLesson,
  startLesson,
  prepareLesson,
  chooseDirection,
]);
