import type { z } from "zod";
import type { fsrsCardStateSchema, reviewCardSchema, reviewStateSchema } from "./review.schema.ts";

export type FsrsCardState = z.infer<typeof fsrsCardStateSchema>;
export type ReviewCard = z.infer<typeof reviewCardSchema>;
export type ReviewState = z.infer<typeof reviewStateSchema>;
