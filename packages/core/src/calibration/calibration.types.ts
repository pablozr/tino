import type { z } from "zod";
import type { calibrationSchema, confidenceSchema } from "./calibration.schema.ts";

export type Confidence = z.infer<typeof confidenceSchema>;
export type Calibration = z.infer<typeof calibrationSchema>;
