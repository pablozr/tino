import type { z } from "zod";
import type { evalBaselineSchema, evalReportSchema, graderResultSchema } from "./eval-report.schema.ts";

export type GraderResult = z.infer<typeof graderResultSchema>;
export type EvalReport = z.infer<typeof evalReportSchema>;
export type EvalBaseline = z.infer<typeof evalBaselineSchema>;
