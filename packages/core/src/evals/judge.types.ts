import type { z } from "zod";
import type { judgeRubricSchema } from "./judge.schema.ts";

export type JudgeRubric = z.infer<typeof judgeRubricSchema>;
