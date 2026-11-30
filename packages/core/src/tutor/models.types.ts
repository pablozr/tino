import type { z } from "zod";
import type { modelConfigSchema, modelNameSchema, modelRoleSchema } from "./models.schema.ts";

export type ModelRole = z.infer<typeof modelRoleSchema>;
export type ModelName = z.infer<typeof modelNameSchema>;
export type ModelConfig = z.infer<typeof modelConfigSchema>;
