import type { z } from "zod";
import type { studiesSchema } from "./studies.schema.ts";

export type Studies = z.infer<typeof studiesSchema>;
