import { z } from "zod";
import { coreMessages } from "../messages.ts";

export const confidenceSchema = z.enum(["chute", "acho", "certeza"]);

/** Janela em dias da calibração e teto da lista "tinha certeza e errou". */
export const CALIBRATION = { windowDays: 60, limit: 5 } as const;

/** Rótulos em português, mantidos para quem ainda não escolhe o idioma; prefira `confidenceLabel`. */
export const CONFIDENCE_LABEL = coreMessages.pt.confidence;

export const calibrationSchema = z.object({
  levels: z.array(z.object({ confidence: confidenceSchema, graded: z.number().int().min(0), right: z.number().int().min(0) })),
  overconfident: z.array(z.object({ concept: z.string().min(1), count: z.number().int().min(1) })),
});
