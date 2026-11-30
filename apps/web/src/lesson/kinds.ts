import type { ExerciseKind } from "@tino/core";
import type { icons } from "../ui/icons.data.ts";

export const exerciseKinds: Record<ExerciseKind, { label: string; icon: keyof typeof icons }> = {
  decidir: { label: "Decidir", icon: "decision" },
  prever: { label: "Prever", icon: "forward" },
  revisar: { label: "Revisar", icon: "recall" },
  explicar: { label: "Explicar de volta", icon: "tutor" },
  especificar: { label: "Especificar", icon: "lesson" },
};
