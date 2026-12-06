import { z } from "zod";

export const confidenceSchema = z.enum(["chute", "acho", "certeza"]);

/** Janela em dias da calibração e teto da lista "tinha certeza e errou". */
export const CALIBRATION = { windowDays: 60, limit: 5 } as const;

export const CONFIDENCE_LABEL = { chute: "Chutando", acho: "Acho que sei", certeza: "Tenho certeza" } as const;

export const calibrationSchema = z.object({
  levels: z.array(z.object({ confidence: confidenceSchema, graded: z.number().int().min(0), right: z.number().int().min(0) })),
  overconfident: z.array(z.object({ concept: z.string().min(1), count: z.number().int().min(1) })),
});
