import { z } from "zod";

// A ordem importa: o juiz escreve a evidência antes de dar a nota.
export const judgeVerdictSchema = z.object({
  criteria: z
    .array(
      z.object({
        id: z.string().min(1),
        evidence: z.array(z.string()).max(3),
        reasoning: z.string().max(400),
        score: z.number().int().min(1).max(4),
      }),
    )
    .min(1),
});

/** Frontmatter de uma rubrica do juiz (não confundir com a régua do exercício, `rubricSchema`). */
export const judgeRubricSchema = z.object({
  id: z.string().min(1),
  criteria: z
    .array(
      z.object({
        id: z.string().min(1),
        description: z.string().min(1),
        anchors: z.object({ "1": z.string().min(1), "2": z.string().min(1), "3": z.string().min(1), "4": z.string().min(1) }),
      }),
    )
    .min(1),
});
