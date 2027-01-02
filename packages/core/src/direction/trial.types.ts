import type { z } from "zod";
import type { trialOutcomeSchema } from "./direction.schema.ts";
import type { closeTrialRequestSchema, trialClosingSchema } from "./trial.schema.ts";

export type TrialOutcome = z.infer<typeof trialOutcomeSchema>;
export type TrialClosing = z.infer<typeof trialClosingSchema>;
export type CloseTrialRequest = z.infer<typeof closeTrialRequestSchema>;
