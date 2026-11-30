import type { z } from "zod";
import type { runRecordSchema } from "./run-record.schema.ts";

export type RunRecord = z.infer<typeof runRecordSchema>;
