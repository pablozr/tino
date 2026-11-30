import type { z } from "zod";
import type { evalCaseSchema } from "./eval-case.schema.ts";

export type EvalCase = z.infer<typeof evalCaseSchema>;
