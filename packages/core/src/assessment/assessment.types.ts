import type { z } from "zod";
import type {
  answerSchema,
  assessmentDaySchema,
  assessmentItemRefSchema,
  assessmentSchema,
  criterionResultSchema,
  criterionVerdictSchema,
  gradeItemSchema,
  graderOutputSchema,
} from "./assessment.schema.ts";

export type CriterionVerdict = z.infer<typeof criterionVerdictSchema>;
export type CriterionResult = z.infer<typeof criterionResultSchema>;
export type AssessmentItemRef = z.infer<typeof assessmentItemRefSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
export type AssessmentDay = z.infer<typeof assessmentDaySchema>;
export type GradeItem = z.infer<typeof gradeItemSchema>;
export type GraderOutput = z.infer<typeof graderOutputSchema>;
export type OptionCheck = NonNullable<Assessment["option"]>;
