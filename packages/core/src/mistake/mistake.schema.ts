import { z } from "zod";

export const mistakePatternSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do padrão de erro deve usar letras minúsculas, números e hífens")
    .max(48),
  label: z.string().min(1).max(80),
});

export const misconceptionSchema = mistakePatternSchema.extend({ option: z.number().int().min(1) });

export const assessmentMistakeSchema = mistakePatternSchema.extend({ source: z.enum(["opcao", "corretor"]) });
