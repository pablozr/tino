import type { z } from "zod";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Course, OutlineItem } from "../course/course.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { trailNodeSchema, trailNodeStateSchema, trailSchema, trailUnitSchema } from "./trail.schema.ts";

export type Trail = z.infer<typeof trailSchema>;
export type TrailUnit = z.infer<typeof trailUnitSchema>;
export type TrailNode = z.infer<typeof trailNodeSchema>;
export type TrailNodeState = z.infer<typeof trailNodeStateSchema>;

export type ResolvedTrailUnit = { item: OutlineItem; nodes: Omit<TrailNode, "state">[] };

export type BuildTrailInput = {
  course: Course;
  /** Aulas escritas deste curso, por lessonId. */
  lessons: ReadonlyMap<string, Lesson>;
  /** Aulas avaliadas de outros cursos, por lessonRefKey. */
  otherLessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>;
  assessments: Assessment[];
  completedLessonIds: ReadonlySet<string>;
  reviewState: ReviewState;
  now: Date;
};
