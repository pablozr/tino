import type { z } from "zod";
import type { judgeRubricSchema, judgeVerdictSchema } from "./judge.schema.ts";

export type JudgeVerdict = z.infer<typeof judgeVerdictSchema>;
export type JudgeRubric = z.infer<typeof judgeRubricSchema>;
