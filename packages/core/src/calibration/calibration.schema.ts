import { z } from "zod";

export const confidenceSchema = z.enum(["chute", "acho", "certeza"]);

export const CONFIDENCE_LABEL = { chute: "Chutando", acho: "Acho que sei", certeza: "Tenho certeza" } as const;
