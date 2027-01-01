import { z } from "zod";
import { weekStart } from "../shared/date.rules.ts";
import { isoDateSchema } from "../shared/id.schema.ts";

export const routineDaySchema = z.object({
  /** 0 = domingo, 6 = sábado. */
  weekday: z.number().int().min(0).max(6),
  /** O que vem logo antes do estudo ("Depois do jantar"). */
  cue: z.string().trim().min(1).max(80).nullable(),
  /** Hora local do lembrete; null = sem lembrete nesse dia. */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "horário deve estar no formato HH:MM").nullable(),
  minutes: z.number().int().min(10).max(90),
  /** Data local em que o dia entrou na rotina, anotada pelo servidor; ausente em arquivo antigo ou escrito à mão. */
  since: isoDateSchema.optional(),
});

/** rotina.json */
export const routineSchema = z
  .object({
    version: z.literal(1),
    days: z.array(routineDaySchema).refine((days) => new Set(days.map((day) => day.weekday)).size === days.length, "cada dia da semana só pode aparecer uma vez"),
    /** Quantos dias da rotina podem faltar sem que a semana deixe de ser cumprida. */
    slack: z.number().int().min(0).max(2),
    /** Segunda-feira da última semana fechada. */
    closedWeek: isoDateSchema.pipe(z.string().refine((date) => weekStart(date) === date, "a semana é identificada pela sua segunda-feira")).nullable(),
  })
  .refine((routine) => routine.slack === 0 || routine.slack < routine.days.length, { path: ["slack"], message: "a folga deve ser menor que o número de dias de estudo" });
