import type { z } from "zod";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Course } from "../course/course.types.ts";
import type { Lesson, LessonRef } from "../lesson/lesson.types.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import type { FragileStep } from "../mistake/mistake.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { TodaySession } from "../session/session.types.ts";
import type { courseEvidenceSchema, evidenceAnswerSchema, evidenceProofSchema, evidenceReasonSchema, evidenceStateSchema, lessonEvidenceSchema } from "./evidence.schema.ts";

export type EvidenceState = z.infer<typeof evidenceStateSchema>;
export type EvidenceReason = z.infer<typeof evidenceReasonSchema>;
export type EvidenceAnswer = z.infer<typeof evidenceAnswerSchema>;
export type EvidenceProof = z.infer<typeof evidenceProofSchema>;
export type LessonEvidence = z.infer<typeof lessonEvidenceSchema>;
export type CourseEvidence = z.infer<typeof courseEvidenceSchema>;
export type WeakBase = NonNullable<CourseEvidence["weakBase"]>;

export type LessonEvidenceInput = {
  ref: LessonRef;
  /** `null` quando a aula não foi escrita ou o arquivo não abre. */
  lesson: Lesson | null;
  assessments: Assessment[];
  reviewState: ReviewState;
  now: Date;
};

export type CourseEvidenceInput = {
  course: Course;
  /** Aulas escritas do plano, por lessonId. */
  lessons: ReadonlyMap<string, Lesson>;
  assessments: Assessment[];
  reviewState: ReviewState;
  /** Passos frágeis que ainda voltam: só dizem que cartões a revisão de hoje traz, nunca mudam o estado de uma aula. */
  fragile: FragileStep[];
  /** A sessão de hoje; `null` se ainda não foi montada. */
  session: TodaySession | null;
  progress: Progress;
  stepAnswers: StepAnswersFile;
  now: Date;
};
