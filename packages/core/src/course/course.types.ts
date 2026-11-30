import type { z } from "zod";
import type { LessonMeta } from "../lesson/lesson.types.ts";
import type { courseSchema, outlineItemSchema } from "./course.schema.ts";

export type Course = z.infer<typeof courseSchema>;
export type OutlineItem = z.infer<typeof outlineItemSchema>;

export type CourseSummary = {
  id: string;
  title: string;
  goal: string;
  lessons: (LessonMeta & { written: true })[];
  planned: OutlineItem[];
  total: number;
};
