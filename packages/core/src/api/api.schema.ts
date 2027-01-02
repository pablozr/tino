import { z } from "zod";
import { confidenceSchema } from "../calibration/calibration.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { stepMoveSchema } from "../lesson/step-answers.schema.ts";
import { directionBriefSchema, directionNameSchema } from "../direction/direction.schema.ts";
import { routineSchema } from "../routine/routine.schema.ts";
import { weekChangeSchema } from "../routine/week-closing.schema.ts";
import { courseIdSchema } from "../shared/id.schema.ts";
import { savedIdSchema } from "../saved/saved.schema.ts";
import { itemStatusSchema } from "../session/session.schema.ts";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(8000),
  context: z
    .object({ lessonRef: lessonRefSchema.optional(), savedId: savedIdSchema.optional(), courseId: courseIdSchema.optional() })
    .refine((c) => !c.lessonRef || !c.courseId || c.lessonRef.courseId === c.courseId, {
      message: "a aula em foco deve ser do estudo",
      path: ["lessonRef"],
    })
    .optional(),
});

/** POST /api/chat/stop: sem `courseId`, para a conversa geral. */
export const stopChatRequestSchema = z.object({ courseId: courseIdSchema.optional() });

/** POST /api/saved: um link ou um assunto solto. */
export const saveRequestSchema = z.object({ text: z.string().trim().min(1).max(2000) });

export const submitExerciseRequestSchema = z.object({
  option: z.number().int().min(1).optional(),
  text: z.string().max(8000).default(""),
  elapsedMs: z.number().int().min(0),
  confidence: confidenceSchema,
});

/** POST /api/courses/:c/lessons/:l/steps: uma resposta a um passo. `asked` é o que estava na tela (askedIn). */
export const answerStepRequestSchema = z.object({ stepId: z.string().min(1).max(32), asked: z.string().min(1), move: stepMoveSchema });

/** POST /api/reviews/answer: a resposta de um cartão de revisão da sessão de hoje. */
export const answerCardRequestSchema = submitExerciseRequestSchema.extend({
  ...lessonRefSchema.shape,
  cardId: z.string().min(1).max(32),
  /** A pergunta que estava na tela: diz qual forma do cartão foi respondida. Ausente = a original. */
  question: z.object({ prompt: z.string().min(1), options: z.array(z.string().min(1)).optional() }).optional(),
});

/** POST /api/courses/:c/lessons/:l/exercise/follow-up: a segunda resposta ou pular a pergunta. */
export const followUpRequestSchema = z.union([z.object({ text: z.string().trim().min(1).max(8000) }), z.object({ skip: z.literal(true) })]);

/** GET /api/today: `?minutes=10` pede também o passo que cabe nesse tempo. */
export const todayQuerySchema = z.object({ minutes: z.string().regex(/^\d+$/, "minutos devem ser um número inteiro").transform(Number).pipe(z.number().min(1).max(90)).optional() });

export const itemStatusRequestSchema = z.object({ status: itemStatusSchema });

export const completeLessonRequestSchema = lessonRefSchema;

/** POST /api/courses/:course/archive */
export const archiveCourseRequestSchema = z.object({ archived: z.boolean() });

/** PUT /api/focus */
export const focusCourseRequestSchema = z.object({ courseId: courseIdSchema });

/** PUT /api/routine: a rotina inteira e a `revision` da última leitura (null = ainda não havia arquivo). */
export const routineRequestSchema = z.object({ routine: routineSchema, revision: z.string().nullable() });

/** POST /api/directions/research. Com `review`, a pesquisa recebe o rumo que a pessoa conferiu e diz o que mudou. */
export const researchDirectionRequestSchema = z.object({ brief: directionBriefSchema, review: z.object({ name: directionNameSchema, revision: z.string().min(1) }).nullable() });

/** POST /api/directions/:name/choose */
export const chooseDirectionRequestSchema = z.object({ directionId: courseIdSchema });

/** POST /api/routine/close-week: a semana e a `revision` que vieram em `weekClosing`, e o que fazer com a rotina. */
export const closeWeekRequestSchema = z.object({ week: routineSchema.shape.closedWeek.unwrap(), revision: z.string().min(1), change: weekChangeSchema });
