import type { z } from "zod";
import type { progressSchema } from "./progress.schema.ts";

export type Progress = z.infer<typeof progressSchema>;
