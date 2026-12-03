import type { z } from "zod";
import type { trailNodeSchema, trailNodeStateSchema, trailSchema, trailUnitSchema } from "./trail.schema.ts";

export type Trail = z.infer<typeof trailSchema>;
export type TrailUnit = z.infer<typeof trailUnitSchema>;
export type TrailNode = z.infer<typeof trailNodeSchema>;
export type TrailNodeState = z.infer<typeof trailNodeStateSchema>;
