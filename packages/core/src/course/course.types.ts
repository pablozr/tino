import type { z } from "zod";
import type { courseSchema, courseSummarySchema, outlineItemSchema } from "./course.schema.ts";

export type Course = z.infer<typeof courseSchema>;
export type OutlineItem = z.infer<typeof outlineItemSchema>;
export type CourseSummary = z.infer<typeof courseSummarySchema>;
