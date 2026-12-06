import type { z } from "zod";
import type {
  answerSchema,
  assessmentDaySchema,
  assessmentItemRefSchema,
  assessmentSchema,
  criterionResultSchema,
  criterionVerdictSchema,
  followUpItemSchema,
  followUpOutputSchema,
  followUpSchema,
  followUpVerdictSchema,
  gradeItemSchema,
  graderOutputSchema,
  reasoningSchema,
  reasoningStepSchema,
} from "./assessment.schema.ts";

export type CriterionVerdict = z.infer<typeof criterionVerdictSchema>;
export type CriterionResult = z.infer<typeof criterionResultSchema>;
export type AssessmentItemRef = z.infer<typeof assessmentItemRefSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
export type AssessmentDay = z.infer<typeof assessmentDaySchema>;
export type GradeItem = z.infer<typeof gradeItemSchema>;
export type GraderOutput = z.infer<typeof graderOutputSchema>;
export type ReasoningStep = z.infer<typeof reasoningStepSchema>;
export type Reasoning = z.infer<typeof reasoningSchema>;
export type FollowUp = z.infer<typeof followUpSchema>;
export type FollowUpVerdict = z.infer<typeof followUpVerdictSchema>;
export type FollowUpItem = z.infer<typeof followUpItemSchema>;
export type FollowUpOutput = z.infer<typeof followUpOutputSchema>;
export type OptionCheck = NonNullable<Assessment["option"]>;
