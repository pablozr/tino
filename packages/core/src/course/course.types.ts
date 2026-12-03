import type { z } from "zod";
import type { conceptMapDraftSchema, courseSchema, courseSummarySchema, outlineConceptSchema, outlineItemSchema } from "./course.schema.ts";

export type Course = z.infer<typeof courseSchema>;
export type CourseSummary = z.infer<typeof courseSummarySchema>;
export type OutlineItem = z.infer<typeof outlineItemSchema>;
export type OutlineConcept = z.infer<typeof outlineConceptSchema>;
export type ConceptMapDraft = z.infer<typeof conceptMapDraftSchema>;
export type ConceptMapTarget = { id: string; title: string; mustInclude: string[] };
