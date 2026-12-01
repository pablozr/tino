import type { Assessment } from "@tino/core";

/** Limiares iguais aos de `ratingFor` no core: 80 ou mais é certo, 50 ou mais é parcial. */
export function cardTone(assessment: Assessment | undefined): "todo" | "wait" | "ok" | "partial" | "miss" {
  if (assessment === undefined) return "todo";
  if (assessment.status === "pendente") return "wait";
  const score = assessment.score ?? 0;
  if (score >= 80) return "ok";
  if (score >= 50) return "partial";
  return "miss";
}
