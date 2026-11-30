import type { z } from "zod";
import type { planSchema, profileSchema } from "./profile.schema.ts";

export type Profile = z.infer<typeof profileSchema>;
export type Plan = z.infer<typeof planSchema>;
export type ConceptStat = { concept: string; average: number; count: number };
