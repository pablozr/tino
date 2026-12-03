import type { z } from "zod";
import type { courseSchema, courseSummarySchema, outlineConceptSchema, outlineItemSchema } from "./course.schema.ts";

export type Course = z.infer<typeof courseSchema>;
export type CourseSummary = z.infer<typeof courseSummarySchema>;
export type OutlineItem = z.infer<typeof outlineItemSchema>;
export type OutlineConcept = z.infer<typeof outlineConceptSchema>;
