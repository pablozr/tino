import { z } from "zod";
import { confidenceSchema } from "../calibration/calibration.schema.ts";
import { lessonIdSchema } from "../lesson/lesson.schema.ts";
import { courseIdSchema, isoDateTimeSchema } from "../shared/id.schema.ts";

const count = z.number().int().min(0);

/** Sem prova, prova incompleta, provado, hora de rever e errou na última. */
export const evidenceStateSchema = z.enum(["none", "incomplete", "proven", "review_due", "wrong_last"]);

/**
 * Por que a resposta não entrou na conta. `same_day`: o dia já tinha um acerto; `clock`: a data não é confiável (no futuro ou
 * fora de ordem); `card_removed`: a pergunta não está mais na aula.
 */
export const evidenceReasonSchema = z.enum(["wrong", "partial", "guess", "pending", "before_last_error", "same_day", "clock", "card_removed"]);

export const evidenceAnswerSchema = z.object({
  at: isoDateTimeSchema,
  source: z.enum(["exercise", "card"]),
  cardId: z.string().min(1).nullable(),
  result: z.enum(["right", "partial", "wrong", "pending"]),
  /** `null` nas respostas anteriores à calibração ou sem a avaliação guardada. */
  confidence: confidenceSchema.nullable(),
  /** Dias locais desde o contato anterior com o mesmo cartão; `null` sem contato anterior ou com data não confiável. */
  daysSincePrevious: count.nullable(),
  counted: z.boolean(),
  /** `null` quando contou. */
  reason: evidenceReasonSchema.nullable(),
});

const tally = { have: count, need: count, missing: count };

/** A conta depois do último erro: dias diferentes com acerto e acertos dados `minDays` ou mais depois do contato anterior. */
export const evidenceProofSchema = z.object({
  days: z.object(tally),
  spaced: z.object({ ...tally, minDays: count }),
});

export const lessonEvidenceSchema = z.object({
  state: evidenceStateSchema,
  proof: evidenceProofSchema,
  /** `due`: dá para revisar agora; `waiting`: respondidos e à espera da correção; `nextReviewAt` pode já ter passado. */
  cards: z.object({ total: count, due: count, waiting: count, nextReviewAt: isoDateTimeSchema.nullable() }),
  /** Da mais antiga para a mais recente. */
  answers: z.array(evidenceAnswerSchema),
});

const weakBaseSchema = z.object({
  lessonId: lessonIdSchema,
  title: z.string(),
  reason: evidenceStateSchema.extract(["wrong_last", "review_due"]),
  /** `review`: a revisão de hoje tem cartões dela; `read`: não tem, e o que resta é reler a aula. */
  action: z.enum(["review", "read"]),
  /** Só em `read`: quando foi o último erro. */
  wrongAt: isoDateTimeSchema.nullable(),
  /** Só em `read`: o nome do erro. Na revisão ele entregaria a resposta da pergunta que vem a seguir. */
  mistake: z.string().nullable(),
  /** Aulas que dependem dela, direta ou indiretamente. */
  dependents: count,
});

export const courseEvidenceSchema = z.object({
  courseId: courseIdSchema,
  /** A aula que o próximo passo sugere neste curso; `null` com todas concluídas. */
  nextLesson: z.object({ lessonId: lessonIdSchema, title: z.string(), written: z.boolean() }).nullable(),
  /** A aula mais importante para rever entre as de que a próxima depende; `null` quando não há nada a fazer por ela hoje. */
  weakBase: weakBaseSchema.nullable(),
  /** As outras para reler (`action: "read"`), por importância: resolvida a primeira, vale a seguinte. */
  otherBases: z.array(weakBaseSchema),
  /** As aulas do plano, na ordem dele; `requires` traz só as dependências diretas. */
  lessons: z.array(
    lessonEvidenceSchema.extend({
      lessonId: lessonIdSchema,
      title: z.string(),
      written: z.boolean(),
      requires: z.array(lessonIdSchema),
      dependents: count,
    }),
  ),
});
