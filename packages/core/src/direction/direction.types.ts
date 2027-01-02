import type { z } from "zod";
import type { directionBriefSchema, directionFileSchema, directionOptionSchema, directionResearchSchema, directionSourceSchema } from "./direction.schema.ts";

export type DirectionBrief = z.infer<typeof directionBriefSchema>;
export type DirectionSource = z.infer<typeof directionSourceSchema>;
export type DirectionOption = z.infer<typeof directionOptionSchema>;
export type DirectionResearch = z.infer<typeof directionResearchSchema>;
export type DirectionFile = z.infer<typeof directionFileSchema>;
/** Rumo lido do cofre, com o nome do arquivo. */
export type DirectionRecord = DirectionFile & { name: string };
export type DirectionStrength = "strong" | "trial" | "weak_trial" | "watch";
