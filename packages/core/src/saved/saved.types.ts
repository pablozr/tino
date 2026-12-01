import type { z } from "zod";
import type { savedItemSchema, savedUpdateSchema } from "./saved.schema.ts";

export type SavedItem = z.infer<typeof savedItemSchema>;
export type SavedDraft = Omit<SavedItem, "id">;
export type SavedUpdate = z.infer<typeof savedUpdateSchema>;
