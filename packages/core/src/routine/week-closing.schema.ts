import { z } from "zod";
import { isoDateSchema } from "../shared/id.schema.ts";
import { routineDaySchema } from "./routine.schema.ts";
import { learningChangesSchema } from "../mastery/learning-change.schema.ts";

const weekday = routineDaySchema.shape.weekday;
const count = z.number().int().min(0).max(7);

/** O resumo da semana passada, uma vez por semana; só fatos, a frase é da interface. */
export const weekClosingSchema = z.object({
  /** Segunda-feira da semana resumida. */
  week: isoDateSchema,
  /** A rotina que o resumo leu: quem fecha a semana manda de volta. */
  revision: z.string().min(1),
  /** Dias da rotina atual, para editar. */
  weekdays: z.array(weekday).min(1),
  /** Dias com estudo, combinados ou não. */
  studied: count,
  /** Dias combinados e quantos tiveram estudo; `null` quando não se sabe desde quando a rotina vale. */
  agreed: z.object({ total: count.min(1), studied: count }).nullable(),
  lessons: z.number().int().min(0),
  /** Houve estudo e a folga cobre o que faltou. */
  fulfilled: z.boolean(),
  /** Dia combinado sem estudo nas duas últimas semanas, que se propõe tirar. */
  drop: weekday.nullable(),
  /** Um cartão que firmou e um que ainda falha na semana. */
  ...learningChangesSchema.shape,
});

export const weekChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep") }),
  z.object({ action: z.literal("remove"), weekday }),
  z.object({
    action: z.literal("edit"),
    weekdays: z.array(weekday).min(1).refine((days) => new Set(days).size === days.length, "cada dia da semana só pode aparecer uma vez"),
  }),
]);
