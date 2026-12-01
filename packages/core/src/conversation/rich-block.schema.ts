import { z } from "zod";

export const svgSourceSchema = z
  .string()
  .trim()
  .max(100_000)
  .regex(/^<svg[\s>]/)
  .refine((source) => source.endsWith("</svg>"));

export const mermaidSourceSchema = z.string().trim().min(1).max(20_000);
