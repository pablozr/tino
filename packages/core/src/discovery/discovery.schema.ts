import { z } from "zod";
import { isoDateSchema } from "../shared/id.schema.ts";

/** Nome do arquivo em `descobertas/`, sem `.md`: `AAAA-MM-DD-<slug>`. */
export const discoveryNameSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/);

export const discoverySourceSchema = z.object({
  title: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
  kind: z.enum(["anchor", "paper", "article"]),
  note: z.string().min(1).max(300),
});

export const discoveryProposalSchema = z.object({
  title: z.string().min(1),
  why: z.string().min(1),
  whatYouWillLearn: z.array(z.string().min(1)).min(3).max(6),
  level: z.enum(["iniciante", "intermediário", "avançado"]),
  sources: z.array(discoverySourceSchema).min(2).max(6),
});

export const discoverySchema = z.object({
  topic: z.string().min(1).max(80),
  proposals: z.array(discoveryProposalSchema).min(2).max(3),
});

export const discoveryFrontmatterSchema = discoverySchema.extend({
  date: isoDateSchema,
  brief: z.string().min(1),
});
