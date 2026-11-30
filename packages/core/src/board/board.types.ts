import type { z } from "zod";
import type { boardCardSchema, boardLaneSchema, boardSchema } from "./board.schema.ts";

export type BoardCard = z.infer<typeof boardCardSchema>;
export type BoardLane = z.infer<typeof boardLaneSchema>;
export type Board = z.infer<typeof boardSchema>;
