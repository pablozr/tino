import type { ExerciseKind } from "@tino/core";
import type { icons } from "../ui/icons.data.ts";

export const exerciseKinds: Record<ExerciseKind, { icon: keyof typeof icons }> = {
  decidir: { icon: "decision" },
  prever: { icon: "forward" },
  revisar: { icon: "recall" },
  explicar: { icon: "tutor" },
  especificar: { icon: "lesson" },
};
