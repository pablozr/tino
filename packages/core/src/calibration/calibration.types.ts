import type { z } from "zod";
import type { confidenceSchema } from "./calibration.schema.ts";

export type Confidence = z.infer<typeof confidenceSchema>;
