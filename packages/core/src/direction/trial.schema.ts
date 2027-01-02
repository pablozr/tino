import { z } from "zod";
import { isoDateSchema } from "../shared/id.schema.ts";
import { directionNameSchema, trialOutcomeSchema } from "./direction.schema.ts";

const count = z.number().int().min(0);

/** O fechamento do teste que passou do prazo; só fatos, a frase é da interface. */
export const trialClosingSchema = z.object({
  /** O rumo e a versão dele que o resumo leu: quem fecha o teste manda de volta. */
  name: directionNameSchema,
  revision: z.string().min(1),
  title: z.string(),
  question: z.string(),
  goodSign: z.string(),
  /** Último dia do teste. */
  endedOn: isoDateSchema,
  /** Do curso do teste, desde a escolha: dias com estudo, aulas concluídas e aulas no total. */
  studied: count,
  lessons: count,
  total: count,
});

/** POST /api/directions/:name/close-trial */
export const closeTrialRequestSchema = z.object({ revision: z.string().min(1), outcome: trialOutcomeSchema });
