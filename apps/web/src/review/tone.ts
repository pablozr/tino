import type { Assessment } from "@tino/core";
import { REVIEW_SCORE } from "@tino/core/review/review.schema.ts";

export function cardTone(assessment: Assessment | undefined): "todo" | "wait" | "ok" | "partial" | "miss" {
  if (assessment === undefined) return "todo";
  if (assessment.status === "pendente") return "wait";
  const score = assessment.score ?? 0;
  if (score >= REVIEW_SCORE.right) return "ok";
  if (score >= REVIEW_SCORE.partial) return "partial";
  return "miss";
}
