import type { z } from "zod";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import type { TrialClosing } from "../direction/trial.types.ts";
import type { WeakBase } from "../mastery/evidence.types.ts";
import type { FragileStep } from "../mistake/mistake.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { Trail } from "../trail/trail.types.ts";
import type { nextStepItemSchema, nextStepSchema, shortStepSchema } from "./next-step.schema.ts";
import type { TodaySession } from "./session.types.ts";

export type NextStep = z.infer<typeof nextStepSchema>;
export type NextStepItem = z.infer<typeof nextStepItemSchema>;
export type ShortStep = z.infer<typeof shortStepSchema>;
/** Um cartão escolhido para a revisão curta. */
export type ReviewCardRef = Extract<ShortStep, { kind: "review" }>["cards"][number];

export type NextStepInput = {
  now: Date;
  /** A sessão de hoje; a de outro dia conta como nenhuma. */
  session: TodaySession | null;
  reviewState: ReviewState;
  /** Passos frágeis que ainda voltam, do mais recente ao mais antigo, dos cursos fora do arquivo. */
  fragile: FragileStep[];
  /** Curso em foco, fora do arquivo; `null` sem foco. */
  focus: { course: CourseSummary; trail: Trail | null } | null;
  /** Só com o foco terminado: o outro estudo já começado, de `startedCourse`. */
  other: CourseSummary | null;
  progress: Progress;
  assessments: Assessment[];
  /** A base fraca da próxima aula do foco, de `courseEvidence`. */
  weakBase: WeakBase | null;
  /** As outras bases para reler, por importância. */
  otherBases: WeakBase[];
  /** O teste da direção que espera fechamento. */
  trial: TrialClosing | null;
};
