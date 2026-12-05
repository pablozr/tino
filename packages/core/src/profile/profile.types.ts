import type { z } from "zod";
import type { planSchema, profileSchema } from "./profile.schema.ts";

export type Profile = z.infer<typeof profileSchema>;
export type Plan = z.infer<typeof planSchema>;
/** `average` é a média das notas; `retention` a média da retenção dos cartões do conceito (null sem cartão revisado); `mastery` a nota já descontada do esquecimento. */
export type ConceptStat = { concept: string; average: number; count: number; retention: number | null; mastery: number };
