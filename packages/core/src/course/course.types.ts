import type { z } from "zod";
import type { courseSchema, courseSummarySchema } from "./course.schema.ts";

export type Course = z.infer<typeof courseSchema>;
export type CourseSummary = z.infer<typeof courseSummarySchema>;
