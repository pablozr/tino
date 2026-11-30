import type { z } from "zod";
import type { evalCaseSchema, evalSuiteSchema } from "./eval-case.schema.ts";

export type EvalSuite = z.infer<typeof evalSuiteSchema>;
export type EvalCase = z.infer<typeof evalCaseSchema>;
