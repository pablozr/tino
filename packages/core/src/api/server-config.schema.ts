import { z } from "zod";
import { modelConfigSchema } from "../tutor/models.schema.ts";

/** Configuração do servidor local depois de resolver flags, ambiente e padrões. */
export const serverConfigSchema = z.object({
  port: z.number().int().min(1).max(65535),
  dataDir: z.string().min(1),
  webDist: z.string().min(1).nullable(),
  tutor: z.enum(["claude", "fake"]),
  parent: z.enum(["utility", "stdin", "none"]),
  enginePicker: z.boolean().optional(),
  enginePreferenceFile: z.string().min(1),
  /** Desligada, o app fica em português e nada é gravado. */
  languageChoice: z.boolean().optional(),
  languageFile: z.string().min(1),
  logDir: z.string().min(1),
  indexFile: z.string().min(1),
  rebuildIndex: z.boolean(),
  devOrigins: z.boolean(),
  mcpHttp: z.boolean().optional(),
  mcpHttpWrites: z.boolean().optional(),
  mcpDesktop: z.boolean().optional(),
  models: modelConfigSchema,
});
