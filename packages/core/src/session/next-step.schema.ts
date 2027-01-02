import { z } from "zod";
import { trialClosingSchema } from "../direction/trial.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { isoDateTimeSchema } from "../shared/id.schema.ts";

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

const weakBase = {
  ...lessonStep,
  reason: z.object({ code: z.literal("weak_base"), wrongAt: isoDateTimeSchema, mistake: z.string().nullable() }),
};

/** Reler a aula de que a próxima depende, porque o aluno errou nela. */
const revisitLesson = z.object({
  kind: z.literal("revisit_lesson"),
  ...weakBase,
  minutes: z.null(),
  /** As outras bases em que ele errou: resolvida esta, vale a primeira delas ainda por reler. */
  others: z.array(z.object(weakBase)),
  /** A aula nova que esperou: a saída de quem não quer reler, ou já releu. */
  before: z.discriminatedUnion("kind", [startLesson, prepareLesson]),
});

/** `reason` leva código e números; a frase é da interface. */
export const nextStepItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("continue_review"), ...reviewStep, reason: z.object({ code: z.literal("review_started"), answered: count, total: count }) }),
  /** O teste da direção passou do prazo: a pessoa diz se continua, ajusta ou troca. */
  z.object({ kind: z.literal("close_trial"), minutes: z.null(), trial: trialClosingSchema, reason: z.object({ code: z.literal("trial_ended") }) }),
  continueLesson,
  z.object({
    kind: z.literal("review"),
    ...reviewStep,
    /**
     * `due` venceram, `early` entraram antecipados e `requiredByNext`, entre os dois, são de aulas que a próxima exige.
     * `fragilePart` é o título do passo mais recente, entre as aulas desses cartões, em que o aluno errou os dois casos.
     * `sureWrong` conta as respostas dessas aulas em que o aluno tinha certeza e errou.
     */
    reason: z.object({ code: z.literal("cards_due"), due: count, early: count, requiredByNext: count, sureWrong: count, fragilePart: z.string().nullable() }),
  }),
  revisitLesson,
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
  revisitLesson,
  continueLesson,
  startLesson,
  prepareLesson,
  chooseDirection,
]);
