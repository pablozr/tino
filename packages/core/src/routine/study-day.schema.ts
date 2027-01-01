import { z } from "zod";
import { isoDateSchema } from "../shared/id.schema.ts";
import { routineDaySchema } from "./routine.schema.ts";

/** O dia de hoje segundo a rotina; sem dias na rotina, segundo o plano, e então todo dia é de estudo. */
export const studyDaySchema = z.object({
  source: z.enum(["routine", "plan"]),
  /** Há rotina e hoje está fora dela. */
  free: z.boolean(),
  /** Minutos combinados para hoje; `null` em dia livre. */
  minutes: z.number().int().min(1).nullable(),
  cue: routineDaySchema.shape.cue,
  time: routineDaySchema.shape.time,
  /** O próximo dia da rotina depois de hoje; `null` sem rotina. */
  next: routineDaySchema.omit({ since: true }).extend({ date: isoDateSchema }).nullable(),
});
