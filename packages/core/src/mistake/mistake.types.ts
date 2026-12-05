import type { z } from "zod";
import type { assessmentMistakeSchema, mistakePatternSchema, misconceptionSchema } from "./mistake.schema.ts";

export type MistakePattern = z.infer<typeof mistakePatternSchema>;
export type Misconception = z.infer<typeof misconceptionSchema>;
export type AssessmentMistake = z.infer<typeof assessmentMistakeSchema>;
